const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('smDesktop',{
  openDrawer:()=>ipcRenderer.invoke('open-drawer')
});
