import { contextBridge, ipcRenderer } from 'electron';

const omniAPI = {
  openFileDialog: () => ipcRenderer.invoke('omni:open-file-dialog'),
  openMultiplePdfDialog: () => ipcRenderer.invoke('omni:open-multiple-pdf-dialog'),
  readFile: (filePath: string) => ipcRenderer.invoke('omni:read-file', filePath),
  writeFile: (filePath: string, data: Uint8Array | string) =>
    ipcRenderer.invoke('omni:write-file', filePath, data),
  saveFileAs: (
    defaultName: string,
    filters: Array<{ name: string; extensions: string[] }>,
    data: Uint8Array | string
  ) => ipcRenderer.invoke('omni:save-file-as', defaultName, filters, data),
  printDocument: () => ipcRenderer.invoke('omni:print-document'),
  printToPdf: (defaultName: string) => ipcRenderer.invoke('omni:print-to-pdf', defaultName),
  showItemInFolder: (filePath: string) =>
    ipcRenderer.invoke('omni:show-item-in-folder', filePath),
  windowMinimize: () => ipcRenderer.send('omni:window-minimize'),
  windowMaximize: () => ipcRenderer.send('omni:window-maximize'),
  windowClose: () => ipcRenderer.send('omni:window-close'),
  onFileOpenedFromOS: (callback: (filePath: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, filePath: string) => callback(filePath);
    ipcRenderer.on('omni:on-file-opened-from-os', listener);
    return () => ipcRenderer.removeListener('omni:on-file-opened-from-os', listener);
  },
};

contextBridge.exposeInMainWorld('omniAPI', omniAPI);
