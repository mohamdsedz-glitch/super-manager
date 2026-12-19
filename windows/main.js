const {app,BrowserWindow,Menu,globalShortcut,shell,ipcMain}=require('electron');
const {execFile}=require('child_process');
const fs=require('fs'),os=require('os');
const path=require('path');
app.setPath('userData',path.join(app.getPath('appData'),'Super Manager')); // keep the old data folder so saved settings survive the rename
if(!app.requestSingleInstanceLock()){app.quit();}
let win;
function create(){
  win=new BrowserWindow({width:1280,height:800,minWidth:900,minHeight:600,show:false,backgroundColor:'#ffffff',
    title:'Hexa tech',autoHideMenuBar:true,webPreferences:{contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.js')}});
  Menu.setApplicationMenu(null);
  win.maximize();
  win.once('ready-to-show',()=>win.show());
  win.loadFile(path.join(__dirname,'app','index.html'));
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
// The PBX uses a self-signed certificate: trust it only for private-network addresses (wss://192.168.x.x:8089 etc.)
app.on('certificate-error',(e,wc,url,err,cert,cb)=>{
  let ok=false;try{const u=new URL(url);ok=/^(wss|https):$/.test(u.protocol)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)}catch(x){}
  if(ok)e.preventDefault();cb(ok);
});
app.on('second-instance',()=>{ if(win){ if(win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(()=>{
  create();
});
app.on('will-quit',()=>globalShortcut.unregisterAll());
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
const PS=`
$name=$env:SM_PRINTER
if(-not $name){$name=(Get-CimInstance Win32_Printer | Where-Object {$_.Default}).Name}
if(-not $name){Write-Error 'no printer';exit 2}
Add-Type -TypeDefinition @"
using System;using System.Runtime.InteropServices;
public class RawP{
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Ansi)]public class DOCINFOA{[MarshalAs(UnmanagedType.LPStr)]public string pDocName;[MarshalAs(UnmanagedType.LPStr)]public string pOutputFile;[MarshalAs(UnmanagedType.LPStr)]public string pDataType;}
[DllImport("winspool.Drv",EntryPoint="OpenPrinterA",SetLastError=true,CharSet=CharSet.Ansi,ExactSpelling=true)]public static extern bool OpenPrinter(string n,out IntPtr h,IntPtr d);
[DllImport("winspool.Drv",EntryPoint="ClosePrinter",SetLastError=true,ExactSpelling=true)]public static extern bool ClosePrinter(IntPtr h);
[DllImport("winspool.Drv",EntryPoint="StartDocPrinterA",SetLastError=true,CharSet=CharSet.Ansi,ExactSpelling=true)]public static extern bool StartDocPrinter(IntPtr h,int l,[In,MarshalAs(UnmanagedType.LPStruct)]DOCINFOA d);
[DllImport("winspool.Drv",EntryPoint="EndDocPrinter",SetLastError=true,ExactSpelling=true)]public static extern bool EndDocPrinter(IntPtr h);
[DllImport("winspool.Drv",EntryPoint="StartPagePrinter",SetLastError=true,ExactSpelling=true)]public static extern bool StartPagePrinter(IntPtr h);
[DllImport("winspool.Drv",EntryPoint="EndPagePrinter",SetLastError=true,ExactSpelling=true)]public static extern bool EndPagePrinter(IntPtr h);
[DllImport("winspool.Drv",EntryPoint="WritePrinter",SetLastError=true,ExactSpelling=true)]public static extern bool WritePrinter(IntPtr h,IntPtr b,int c,out int w);
public static bool Send(string printer,byte[] data){IntPtr h;if(!OpenPrinter(printer,out h,IntPtr.Zero))return false;var di=new DOCINFOA();di.pDocName="Hexa tech";di.pDataType="RAW";bool ok=false;
if(StartDocPrinter(h,1,di)){if(StartPagePrinter(h)){IntPtr p=Marshal.AllocCoTaskMem(data.Length);Marshal.Copy(data,0,p,data.Length);int w;ok=WritePrinter(h,p,data.Length,out w);Marshal.FreeCoTaskMem(p);EndPagePrinter(h);}EndDocPrinter(h);}ClosePrinter(h);return ok;}
}
"@
$bytes=if($env:SM_FILE){[System.IO.File]::ReadAllBytes($env:SM_FILE)}else{[byte[]](0x1B,0x70,0x00,0x19,0xFA)}
if(-not [RawP]::Send($name,$bytes)){Write-Error 'send failed';exit 3}
`;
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
  const f=path.join(os.tmpdir(),'sm-drawer-'+Date.now()+'.bin'),ps=path.join(os.tmpdir(),'sm-drawer.ps1');
  fs.writeFileSync(f,buf);fs.writeFileSync(ps,PS);
  execFile('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',ps],{env:Object.assign({},process.env,{SM_PRINTER:printer,SM_FILE:f}),windowsHide:true,timeout:15000},(err,so,se)=>{try{fs.unlinkSync(f)}catch(e){}res({ok:!err,error:err?String(se||err.message).slice(0,300):''})});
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
    const f=path.join(os.tmpdir(),'sm-ticket-'+Date.now()+'.bin'),ps=path.join(os.tmpdir(),'sm-drawer.ps1');
    fs.writeFileSync(f,buf);fs.writeFileSync(ps,PS);
    execFile('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',ps],{env:Object.assign({},process.env,{SM_PRINTER:job.win||'',SM_FILE:f}),windowsHide:true,timeout:20000},(err,so,se)=>{try{fs.unlinkSync(f)}catch(e){}res({ok:!err,error:err?String(se||err.message):''})});
  }catch(e){res({ok:false,error:String(e.message)})}
}));
// List of printers installed in Windows (for the settings screen)
ipcMain.handle('list-printers',async()=>{try{const l=await win.webContents.getPrintersAsync();return l.map(p=>p.name)}catch(e){return []}});
