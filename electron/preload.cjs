const { contextBridge, ipcRenderer } = require('electron');

// Expõe uma ponte super segura e estreita entre o Node.js interno e a janela do navegador React.
contextBridge.exposeInMainWorld('electronAPI', {
  printTicket: (html) => ipcRenderer.invoke('print-ticket', html)
});
