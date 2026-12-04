export const APP_CONFIG = {
  name: 'OmniEditer',
  version: '1.0.0',
  autosaveDebounceMs: 800,
  maxRecentFiles: 15,
  storageKeys: {
    recentFiles: 'omniediter:recent-files',
    draftPrefix: 'omniediter:draft:',
    session: 'omniediter:session',
    settings: 'omniediter:settings',
  },
  defaultSettings: {
    language: 'ko' as const,
    theme: 'cyberpunk' as const,
    autosaveEnabled: true,
    sidebarOpen: true,
    sidebarWidth: 256,
    scanlinesEnabled: true,
    catEnabled: true,
    fontSize: 15,
  },
  supportedExtensions: {
    markdown: ['.md', '.markdown', '.txt'],
    pdf: ['.pdf'],
    hwp: ['.hwp', '.hwpx'],
    ppt: ['.pptx'],
  },
} as const;

export const IPC_CHANNELS = {
  OPEN_FILE_DIALOG: 'omni:open-file-dialog',
  OPEN_MULTIPLE_PDF_DIALOG: 'omni:open-multiple-pdf-dialog',
  READ_FILE: 'omni:read-file',
  WRITE_FILE: 'omni:write-file',
  SAVE_FILE_AS: 'omni:save-file-as',
  PRINT_DOCUMENT: 'omni:print-document',
  PRINT_TO_PDF: 'omni:print-to-pdf',
  WINDOW_MINIMIZE: 'omni:window-minimize',
  WINDOW_MAXIMIZE: 'omni:window-maximize',
  WINDOW_CLOSE: 'omni:window-close',
  ON_FILE_OPENED_FROM_OS: 'omni:on-file-opened-from-os',
} as const;
