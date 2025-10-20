export interface ElectronAPI {
  getPropositions: () => Promise<{ success: boolean; data?: any; error?: string }>;
  getPropositionById: (id: number) => Promise<{ success: boolean; data?: any; error?: string }>;
  selectDatabaseFile: () => Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  loadDatabase: (filePath: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  getCurrentDbPath: () => Promise<{ success: boolean; path?: string; error?: string }>;
  toggleChatWindow: () => Promise<{ success: boolean; open?: boolean; error?: string }>;
  closeChatWindow: () => Promise<{ success: boolean; error?: string }>;
  onNewPropositions: (callback: (propositions: any[]) => void) => void;
  removeNewPropositionsListener: () => void;
  setChatIgnoreMouse: (ignore: boolean) => Promise<{ success: boolean; error?: string }>;
  getRecentPropositions: (limit: number) => Promise<{ success: boolean; data?: any; error?: string }>;
  captureScreenshot: () => Promise<{ success: boolean; screenshot?: string; error?: string }>;
  chatCompletion: (params: { apiBaseUrl: string; messages: any[]; temperature?: number }) => Promise<{ success: boolean; data?: any; error?: string }>;
  gumCompletion: (params: any) => Promise<{ success: boolean; data?: any; error?: string; cancelled?: boolean }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
