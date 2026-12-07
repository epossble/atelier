const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  openMedia: (kindFilter = 'all') => ipcRenderer.invoke('dialog:openMedia', kindFilter),
  toMediaInfo: (filePath) => ipcRenderer.invoke('file:toMediaInfo', filePath),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  importSrt: () => ipcRenderer.invoke('dialog:importSrt'),
  exportSrt: (payload) => ipcRenderer.invoke('dialog:exportSrt', payload),
  exportImage: (payload) => ipcRenderer.invoke('dialog:exportImage', payload),
  exportMp4: (payload) => ipcRenderer.invoke('video:exportMp4', payload),
  cancelExport: () => ipcRenderer.invoke('video:cancelExport'),
  onExportProgress: (cb) => {
    const listener = (_event, data) => cb(data);
    ipcRenderer.on('video:exportProgress', listener);
    return () => ipcRenderer.removeListener('video:exportProgress', listener);
  },
  loadStore: () => ipcRenderer.invoke('store:load'),
  saveStore: (state) => ipcRenderer.invoke('store:save', state),
});
