const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPropositions: () => 
    ipcRenderer.invoke('get-propositions'),
  
  getPropositionById: (id: number) => 
    ipcRenderer.invoke('get-proposition-by-id', id),
  
  selectDatabaseFile: () => 
    ipcRenderer.invoke('select-database-file'),
  
  loadDatabase: (filePath: string) => 
    ipcRenderer.invoke('load-database', filePath),
  
  getCurrentDbPath: () => 
    ipcRenderer.invoke('get-current-db-path'),
  
  toggleChatWindow: () => 
    ipcRenderer.invoke('toggle-chat-window'),
  
  closeChatWindow: () => 
    ipcRenderer.invoke('close-chat-window'),
});
