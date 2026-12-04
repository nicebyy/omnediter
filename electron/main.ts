import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL || process.argv.includes('--dev'));
const TEXT_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.json']);
const SUPPORTED_FILE_RE = /\.(md|markdown|txt|pdf|hwp|hwpx|pptx)$/i;

let mainWindow: BrowserWindow | null = null;
let pendingFilePath: string | null = null;

function extractSupportedFileArg(argv: string[]): string | null {
  for (const raw of argv.slice(1)) {
    if (!raw || raw.startsWith('-')) continue;
    const cleaned = raw.replace(/^"|"$/g, '');
    if (!SUPPORTED_FILE_RE.test(cleaned)) continue;
    const resolved = path.resolve(cleaned);
    if (existsSync(resolved)) return resolved;
  }
  return null;
}

function dispatchOpenFile(filePath: string) {
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('omni:on-file-opened-from-os', filePath);
  } else {
    pendingFilePath = filePath;
  }
}

function isTextFile(filePath: string): boolean {
  return TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function readDocumentFile(filePath: string) {
  const buf = await fs.readFile(filePath);
  const fileName = path.basename(filePath);
  if (isTextFile(filePath)) {
    return {
      canceled: false,
      filePath,
      fileName,
      text: buf.toString('utf8'),
    };
  }
  return {
    canceled: false,
    filePath,
    fileName,
    data: new Uint8Array(buf),
  };
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#05070e',
    frame: false,
    titleBarStyle: 'hidden',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev && !app.isPackaged) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-finish-load', () => {
    const target = pendingFilePath ?? extractSupportedFileArg(process.argv);
    pendingFilePath = null;
    if (target) {
      mainWindow?.webContents.send('omni:on-file-opened-from-os', target);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const target = extractSupportedFileArg(commandLine);
    if (target) dispatchOpenFile(target);
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (SUPPORTED_FILE_RE.test(filePath)) {
      dispatchOpenFile(filePath);
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
ipcMain.handle('omni:open-file-dialog', async () => {
  if (!mainWindow) return { canceled: true };
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      {
        name: 'All Supported Documents',
        extensions: ['md', 'markdown', 'txt', 'pdf', 'hwp', 'hwpx', 'pptx'],
      },
      { name: 'Markdown & Text', extensions: ['md', 'markdown', 'txt'] },
      { name: 'PDF Documents', extensions: ['pdf'] },
      { name: 'Hancom HWP / HWPX', extensions: ['hwp', 'hwpx'] },
      { name: 'PowerPoint PPTX', extensions: ['pptx'] },
    ],
  });

  if (res.canceled || res.filePaths.length === 0) {
    return { canceled: true };
  }

  return readDocumentFile(res.filePaths[0]);
});

ipcMain.handle('omni:open-multiple-pdf-dialog', async () => {
  if (!mainWindow) return { canceled: true, files: [] };
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  });

  if (res.canceled || res.filePaths.length === 0) {
    return { canceled: true, files: [] };
  }

  const files = await Promise.all(
    res.filePaths.map(async (fp) => {
      const buf = await fs.readFile(fp);
      return {
        filePath: fp,
        fileName: path.basename(fp),
        data: new Uint8Array(buf),
      };
    })
  );

  return { canceled: false, files };
});

ipcMain.handle('omni:read-file', async (_event, filePath: string) => {
  try {
    return await readDocumentFile(filePath);
  } catch {
    return { canceled: true };
  }
});

ipcMain.handle(
  'omni:write-file',
  async (_event, filePath: string, data: Uint8Array | string) => {
    try {
      if (typeof data === 'string') {
        await fs.writeFile(filePath, data, 'utf8');
      } else {
        await fs.writeFile(filePath, Buffer.from(data));
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
);

ipcMain.handle(
  'omni:save-file-as',
  async (
    _event,
    defaultName: string,
    filters: Array<{ name: string; extensions: string[] }>,
    data: Uint8Array | string
  ) => {
    if (!mainWindow) return { canceled: true };
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName,
      filters,
    });

    if (res.canceled || !res.filePath) {
      return { canceled: true };
    }

    try {
      if (typeof data === 'string') {
        await fs.writeFile(res.filePath, data, 'utf8');
      } else {
        await fs.writeFile(res.filePath, Buffer.from(data));
      }
      return {
        canceled: false,
        filePath: res.filePath,
        fileName: path.basename(res.filePath),
      };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
);

ipcMain.handle('omni:print-document', async () => {
  if (!mainWindow) return { ok: false, error: 'No active window' };
  return new Promise<{ ok: boolean; error?: string }>((resolve) => {
    mainWindow?.webContents.print({ printBackground: false }, (success, failureReason) => {
      resolve(success ? { ok: true } : { ok: false, error: failureReason });
    });
  });
});

ipcMain.handle('omni:print-to-pdf', async (_event, defaultName: string) => {
  if (!mainWindow) return { canceled: true };
  const res = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName.replace(/\.[^.]+$/, '') + '.pdf',
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });

  if (res.canceled || !res.filePath) {
    return { canceled: true };
  }

  try {
    const pdfBuf = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
    });
    await fs.writeFile(res.filePath, pdfBuf);
    return {
      canceled: false,
      filePath: res.filePath,
      fileName: path.basename(res.filePath),
    };
  } catch (err) {
    return {
      canceled: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
});

ipcMain.handle('omni:show-item-in-folder', (_event, filePath: string) => {
  if (filePath) {
    shell.showItemInFolder(filePath);
  }
});

ipcMain.on('omni:window-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('omni:window-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.on('omni:window-close', () => {
  mainWindow?.close();
});
