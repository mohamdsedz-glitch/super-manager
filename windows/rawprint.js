// RAW printing through the Windows spooler (cash drawer pulse + ESC/POS tickets).
// Starting PowerShell and compiling the helper takes 1-2 seconds, so ONE helper process is started with the app
// and kept ready; every job is then a single line on its stdin and takes milliseconds.
const {spawn}=require('child_process');
const fs=require('fs'),os=require('os'),path=require('path');
const PS=`
$ErrorActionPreference='Stop'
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
Add-Type -AssemblyName System.Drawing
[Console]::Out.WriteLine('READY')
while($true){
  $l=[Console]::In.ReadLine()
  if($null -eq $l){break}
  $p=$l.Split('|');if($p.Length -lt 3){continue}
  try{
    $name=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))
    if(-not $name){$name=(New-Object System.Drawing.Printing.PrinterSettings).PrinterName}
    $f=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[2]))
    if([RawP]::Send($name,[System.IO.File]::ReadAllBytes($f))){[Console]::Out.WriteLine($p[0]+'|OK')}
    else{[Console]::Out.WriteLine($p[0]+'|ERR|printer not found or not ready')}
  }catch{[Console]::Out.WriteLine($p[0]+'|ERR|'+($_.Exception.Message -replace '[\\r\\n|]',' '))}
}
`;
let w=null,seq=0;const jobs=new Map(),b64=t=>Buffer.from(String(t),'utf8').toString('base64');
function finish(id,r){const j=jobs.get(id);if(!j)return;jobs.delete(id);clearTimeout(j.t);try{fs.unlinkSync(j.f)}catch(e){}j.res(r)}
function start(){
  if(w||process.platform!=='win32')return;
  const ps=path.join(os.tmpdir(),'hexa-raw-'+process.pid+'.ps1');fs.writeFileSync(ps,PS);
  const me=w=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',ps],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let buf='',err='';
  me.stdout.on('data',d=>{buf+=d;let k;while((k=buf.indexOf('\n'))>=0){const p=buf.slice(0,k).trim().split('|');buf=buf.slice(k+1);if(p.length>1)finish(Number(p[0]),p[1]==='OK'?{ok:true}:{ok:false,error:p[2]||'send failed'})}});
  me.stderr.on('data',d=>{err=(err+d).slice(-300)});
  me.stdin.on('error',()=>{});
  const gone=e=>{if(w===me)w=null;for(const [id,j] of [...jobs])if(j.w===me)finish(id,{ok:false,error:String(e||err||'print helper stopped')})};
  me.on('error',e=>gone(e.message));me.on('exit',()=>gone());
}
// A job that gets no answer in time is reported as failed and the helper is restarted (never re-sent: it could print twice).
function send(printer,data,ms){
  return new Promise(res=>{
    try{
      start();if(!w)return res({ok:false,error:'windows only'});
      const id=++seq,me=w,f=path.join(os.tmpdir(),'hexa-'+process.pid+'-'+id+'.bin');fs.writeFileSync(f,data);
      jobs.set(id,{res,f,w:me,t:setTimeout(()=>{finish(id,{ok:false,error:'timeout'});if(w===me){w=null;start()}try{me.kill()}catch(e){}},ms||20000)});
      me.stdin.write(id+'|'+b64(printer||'')+'|'+b64(f)+'\n');
    }catch(e){res({ok:false,error:String(e.message)})}
  });
}
function stop(){const me=w;w=null;if(me)try{me.stdin.end()}catch(e){}}
module.exports={start,send,stop};
