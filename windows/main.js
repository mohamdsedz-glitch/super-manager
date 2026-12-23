const {app,BrowserWindow,Menu,globalShortcut,shell,ipcMain}=require('electron');
const fs=require('fs'),os=require('os'),crypto=require('crypto');
const path=require('path');
app.setPath('userData',path.join(app.getPath('appData'),'Super Manager')); // keep the old data folder so saved settings survive the rename
if(!app.requestSingleInstanceLock()){app.quit();}
let win;
// ---- Activation gate: this build (including the portable .exe) only runs after the right password is
// entered once per machine. The hash below is checked, never the plain password, and a small marker file
// (holding that same hash) is left in this Windows user's app-data folder so the legitimate customer is
// not asked again on this machine — a copy of the .exe moved to another machine starts with no marker file
// and asks again.
const ACTIVATION_HASH='04b4444302a847bde2d0597b281c39efab0ffd1e45d25e5c41399d67e8fbb3b3';
const activationFile=()=>path.join(app.getPath('userData'),'activation.ok');
function isActivated(){try{return fs.readFileSync(activationFile(),'utf8').trim()===ACTIVATION_HASH}catch(e){return false}}
function activate(pw){
  const ok=crypto.createHash('sha256').update(String(pw||'')).digest('hex')===ACTIVATION_HASH;
  if(ok){try{fs.mkdirSync(app.getPath('userData'),{recursive:true});fs.writeFileSync(activationFile(),ACTIVATION_HASH)}catch(e){}}
  return ok;
}
ipcMain.handle('gate-submit',(ev,pw)=>{
  const ok=activate(pw);
  if(ok&&win)win.loadFile(path.join(__dirname,'app','index.html'));
  return ok;
});
function create(){
  win=new BrowserWindow({width:1280,height:800,minWidth:900,minHeight:600,show:false,backgroundColor:'#193944',
    title:'Hexa tech',autoHideMenuBar:true,webPreferences:{contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.js')}});
  Menu.setApplicationMenu(null);
  win.maximize();
  win.once('ready-to-show',()=>win.show());
  win.loadFile(isActivated()?path.join(__dirname,'app','index.html'):path.join(__dirname,'gate.html'));
  // F11 = toggle full screen, Ctrl+R = reload (only while this window is focused)
  win.webContents.on('before-input-event',(ev,input)=>{
    if(input.type!=='keyDown')return;
    if(input.key==='F11'){win.setFullScreen(!win.isFullScreen());ev.preventDefault()}
    else if(input.control&&(input.key==='r'||input.key==='R')){win.reload();ev.preventDefault()}
  });
  // external links open in the browser
  win.webContents.setWindowOpenHandler(({url})=>{ if(/^https?:/.test(url)) shell.openExternal(url); return {action:'deny'}; });
  // Camera (QR scanner) permission
  win.webContents.session.setPermissionRequestHandler((wc,perm,cb)=>cb(['media','fullscreen'].includes(perm)));
}
// Every tenant's PBX serves its admin panel and its secure call-center WebSocket on the same
// port (8089), whether reached on the local network (wss://192.168.x.x:8089) or from outside
// (wss://<public-ip>:8089). The PBX's certificate there is self-signed, so trust it on that one
// port regardless of the IP being private or public — never on any other port.
app.on('certificate-error',(e,wc,url,err,cert,cb)=>{
  let ok=false;try{const u=new URL(url);ok=/^(wss|https):$/.test(u.protocol)&&u.port==='8089'}catch(x){}
  if(ok)e.preventDefault();cb(ok);
});
app.on('second-instance',()=>{ if(win){ if(win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(()=>{
  create();raw.start(); // warm up: the first drawer/print is instant too
});
app.on('will-quit',()=>{globalShortcut.unregisterAll();raw.stop()});
// ---- Offline cache: the app keeps a local copy of its data (and the last sign-in record) in the user data folder ----
const cacheFile=k=>path.join(app.getPath('userData'),'offline-'+String(k).replace(/[^a-z0-9_-]/gi,'_')+'.json');
function cacheWrite(k,v){try{const f=cacheFile(k),t=f+'.tmp';fs.writeFileSync(t,v);fs.renameSync(t,f);return true}catch(e){return false}}
ipcMain.on('cache-read',(ev,k)=>{try{ev.returnValue=fs.readFileSync(cacheFile(k),'utf8')}catch(e){ev.returnValue=''}});
ipcMain.on('cache-write',(ev,k,v)=>{ev.returnValue=cacheWrite(k,v)});
ipcMain.handle('cache-write',(ev,k,v)=>cacheWrite(k,v));
// Signed in = full screen (no title bar, no taskbar). Signed out = normal window with minimize / maximize / close.
ipcMain.handle('set-fs',(ev,on)=>{
  if(!win)return false;
  if(on){win.setFullScreen(true)}
  else{win.setFullScreen(false);win.maximize()}
  return true;
});
app.on('window-all-closed',()=>app.quit());

// ---- Cash drawer: sends the ESC/POS "open drawer" pulse to the receipt printer (Windows only) ----
// Printer name: optional file  %APPDATA%/Super Manager/printer.txt  (one line). Empty = the Windows default printer.
const raw=require('./rawprint');
// Pulse on both drawer pins (pin 2 and pin 5): different drawers are wired to different pins.
const PULSE=Buffer.from([0x1B,0x70,0x00,0x19,0xFA,0x1B,0x70,0x01,0x19,0xFA]);
function sendRaw(job,buf,res){
  if(job.type==='ip'&&job.ip){
    const s=new net.Socket();let done=false;const fin=r=>{if(!done){done=true;try{s.destroy()}catch(e){}res(r)}};
    s.setTimeout(5000,()=>fin({ok:false,error:'timeout '+job.ip}));
    s.on('error',e=>fin({ok:false,error:String(e.message)}));
    s.connect(Number(job.port)||9100,job.ip,()=>s.end(buf,()=>setTimeout(()=>fin({ok:true}),200)));
    return;
  }
  if(process.platform!=='win32')return res({ok:false,error:'windows only'});
  let printer=job.win||'';
  if(!printer){try{printer=fs.readFileSync(path.join(app.getPath('userData'),'printer.txt'),'utf8').trim()}catch(e){}}
  raw.send(printer,buf,15000).then(res);
}
ipcMain.handle('open-ext',async(ev,u)=>{if(!/^(https?|whatsapp):/i.test(String(u)))return false;try{await shell.openExternal(String(u));return true}catch(e){return false}});
ipcMain.handle('open-drawer',(ev,job)=>new Promise(res=>{try{sendRaw(job||{},PULSE,res)}catch(e){res({ok:false,error:String(e.message)})}}));

// ---- Ticket printing: the app draws the ticket as an image (so Arabic prints correctly) and sends it as ESC/POS raster ----
// job = {type:'win'|'ip', win:'Printer name', ip:'192.168.1.50', port:9100, w:72 (bytes per row), h:rows, data:<base64 1-bit image>}
const net=require('net');
function escpos(job){
  const img=Buffer.from(job.data,'base64'),w=job.w,h=job.h,parts=[Buffer.from([0x1B,0x40])];
  for(let y=0;y<h;y+=128){                       // bands of 128 rows: safest for cheap printers
    const n=Math.min(128,h-y);
    parts.push(Buffer.from([0x1D,0x76,0x30,0x00,w&255,w>>8,n&255,n>>8]),img.subarray(y*w,(y+n)*w));
  }
  parts.push(Buffer.from([0x1B,0x64,0x04,0x1D,0x56,0x42,0x00]));  // feed 4 lines + partial cut
  // Alert: ESC B n t = built-in buzzer (Xprinter and compatible). Kitchen printers also get the drawer-port pulse, which drives an
  // external kitchen bell. Sent after the cut and followed by a reset, so a printer that does not know ESC B prints normally.
  const n=Math.min(9,Number(job.beep)||0);
  if(n){parts.push(Buffer.from([0x1B,0x42,n,0x03]));if(job.bell)parts.push(PULSE);parts.push(Buffer.from([0x1B,0x40]))}
  return Buffer.concat(parts);
}
ipcMain.handle('print-raster',(ev,job)=>new Promise(res=>{
  try{
    const buf=escpos(job);
    if(job.type==='ip'){
      const s=new net.Socket();let done=false;const fin=r=>{if(!done){done=true;try{s.destroy()}catch(e){}res(r)}};
      s.setTimeout(6000,()=>fin({ok:false,error:'timeout'}));
      s.on('error',e=>fin({ok:false,error:String(e.message)}));
      s.connect(Number(job.port)||9100,job.ip,()=>s.end(buf,()=>setTimeout(()=>fin({ok:true}),300)));
      return;
    }
    if(process.platform!=='win32')return res({ok:false,error:'windows only'});
    raw.send(job.win||'',buf,20000).then(res);
  }catch(e){res({ok:false,error:String(e.message)})}
}));
// List of printers installed in Windows (for the settings screen)
ipcMain.handle('list-printers',async()=>{try{const l=await win.webContents.getPrintersAsync();return l.map(p=>p.name)}catch(e){return []}});
