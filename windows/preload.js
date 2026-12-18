const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('smDesktop',{
  openDrawer:()=>ipcRenderer.invoke('open-drawer'),
  print:job=>ipcRenderer.invoke('print-raster',job),
  listPrinters:()=>ipcRenderer.invoke('list-printers'),
  openExternal:u=>ipcRenderer.invoke('open-ext',String(u)),
  setFullscreen:on=>ipcRenderer.invoke('set-fs',!!on),
  cacheRead:k=>ipcRenderer.sendSync('cache-read',String(k)),
  cacheWrite:(k,v)=>ipcRenderer.invoke('cache-write',String(k),String(v)),
  cacheWriteSync:(k,v)=>ipcRenderer.sendSync('cache-write',String(k),String(v))
});
