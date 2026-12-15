const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('smDesktop',{
  openDrawer:()=>ipcRenderer.invoke('open-drawer'),
  print:job=>ipcRenderer.invoke('print-raster',job),
  listPrinters:()=>ipcRenderer.invoke('list-printers'),
  setFullscreen:on=>ipcRenderer.invoke('set-fs',!!on)
});
