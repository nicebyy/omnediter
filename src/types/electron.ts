export interface FileDialogResult {
  canceled: boolean;
  filePath?: string;
  fileName?: string;
  data?: Uint8Array;
  text?: string;
}

export interface MultiPdfDialogResult {
  canceled: boolean;
  files: Array<{
    filePath: string;
    fileName: string;
    data: Uint8Array;
  }>;
}

export interface SaveFileResult {
  canceled: boolean;
  filePath?: string;
  fileName?: string;
  error?: string;
}

export interface OmniElectronAPI {
  openFileDialog: () => Promise<FileDialogResult>;
  openMultiplePdfDialog: () => Promise<MultiPdfDialogResult>;
  readFile: (filePath: string) => Promise<FileDialogResult>;
  writeFile: (filePath: string, data: Uint8Array | string) => Promise<{ ok: boolean; error?: string }>;
  saveFileAs: (
    defaultName: string,
    filters: Array<{ name: string; extensions: string[] }>,
    data: Uint8Array | string
  ) => Promise<SaveFileResult>;
  printDocument: () => Promise<{ ok: boolean; error?: string }>;
  printToPdf: (defaultName: string) => Promise<SaveFileResult>;
  showItemInFolder: (filePath: string) => Promise<void>;
  windowMinimize: () => void;
  windowMaximize: () => void;
  windowClose: () => void;
  onFileOpenedFromOS: (callback: (filePath: string) => void) => () => void;
}

declare global {
  interface Window {
    omniAPI?: OmniElectronAPI;
  }
}
