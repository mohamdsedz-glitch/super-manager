const {app,BrowserWindow,Menu,globalShortcut,shell}=require('electron');
const path=require('path');
if(!app.requestSingleInstanceLock()){app.quit();}
let win;
function create(){
  win=new BrowserWindow({width:1280,height:800,minWidth:900,minHeight:600,show:false,backgroundColor:'#ffffff',
    title:'Super Manager',autoHideMenuBar:true,webPreferences:{contextIsolation:true,sandbox:true}});
  Menu.setApplicationMenu(null);
  win.maximize();
  win.once('ready-to-show',()=>win.show());
  win.loadFile(path.join(__dirname,'app','index.html'));
  // external links open in the browser
  win.webContents.setWindowOpenHandler(({url})=>{ if(/^https?:/.test(url)) shell.openExternal(url); return {action:'deny'}; });
  // Camera (QR scanner) permission
  win.webContents.session.setPermissionRequestHandler((wc,perm,cb)=>cb(['media','fullscreen'].includes(perm)));
}
app.on('second-instance',()=>{ if(win){ if(win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(()=>{
  create();
  // F11 = full screen (kiosk-like), Ctrl+R = reload
  globalShortcut.register('F11',()=>win&&win.setFullScreen(!win.isFullScreen()));
  globalShortcut.register('CommandOrControl+R',()=>win&&win.reload());
});
app.on('will-quit',()=>globalShortcut.unregisterAll());
app.on('window-all-closed',()=>app.quit());
