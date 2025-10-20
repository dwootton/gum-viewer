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
  
  onNewPropositions: (callback: (propositions: any[]) => void) => {
    ipcRenderer.on('new-propositions', (_event: any, propositions: any) => callback(propositions));
  },
  
  removeNewPropositionsListener: () => {
    ipcRenderer.removeAllListeners('new-propositions');
  },
  
  setChatIgnoreMouse: (ignore: boolean) => 
    ipcRenderer.invoke('set-chat-ignore-mouse', ignore),
  
  getRecentPropositions: (limit: number) => 
    ipcRenderer.invoke('get-recent-propositions', limit),
  
  captureScreenshot: () =>
    ipcRenderer.invoke('capture-screenshot'),
  
  chatCompletion: (params: { apiBaseUrl: string; messages: any[]; temperature?: number }) =>
    ipcRenderer.invoke('chat-completion', params),
  
  gumCompletion: (params: any) =>
    ipcRenderer.invoke('gum-completion', params),
});
