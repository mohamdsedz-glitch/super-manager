const {app,BrowserWindow,Menu,globalShortcut,shell,ipcMain}=require('electron');
const {execFile}=require('child_process');
const fs=require('fs'),os=require('os');
const path=require('path');
if(!app.requestSingleInstanceLock()){app.quit();}
let win;
function create(){
  win=new BrowserWindow({width:1280,height:800,minWidth:900,minHeight:600,show:false,backgroundColor:'#ffffff',
    title:'Super Manager',autoHideMenuBar:true,webPreferences:{contextIsolation:true,sandbox:true,preload:path.join(__dirname,'preload.js')}});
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
public static bool Send(string printer,byte[] data){IntPtr h;if(!OpenPrinter(printer,out h,IntPtr.Zero))return false;var di=new DOCINFOA();di.pDocName="Cash drawer";di.pDataType="RAW";bool ok=false;
if(StartDocPrinter(h,1,di)){if(StartPagePrinter(h)){IntPtr p=Marshal.AllocCoTaskMem(data.Length);Marshal.Copy(data,0,p,data.Length);int w;ok=WritePrinter(h,p,data.Length,out w);Marshal.FreeCoTaskMem(p);EndPagePrinter(h);}EndDocPrinter(h);}ClosePrinter(h);return ok;}
}
"@
$bytes=[byte[]](0x1B,0x70,0x00,0x19,0xFA)
if(-not [RawP]::Send($name,$bytes)){Write-Error 'send failed';exit 3}
`;
ipcMain.handle('open-drawer',()=>new Promise(res=>{
  if(process.platform!=='win32')return res({ok:false,error:'windows only'});
  let printer='';
  try{printer=fs.readFileSync(path.join(app.getPath('userData'),'printer.txt'),'utf8').trim()}catch(e){}
  const f=path.join(os.tmpdir(),'sm-drawer.ps1');
  fs.writeFileSync(f,PS);
  execFile('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',f],{env:Object.assign({},process.env,{SM_PRINTER:printer}),windowsHide:true,timeout:15000},(err,so,se)=>res({ok:!err,error:err?String(se||err.message):''}));
}));
