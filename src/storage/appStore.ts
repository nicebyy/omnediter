import { create } from 'zustand';
import { APP_CONFIG } from '../constants/config';
import { DebouncedAutosaver } from '../core/autosave';
import { createDefaultHwpDocument, exportHwpxBuffer, parseHwpBuffer } from '../core/hwpEngine';
import { applyPdfEdits, inspectPdfPages, mergePdfBuffers } from '../core/pdfEngine';
import { createDefaultPptDocument, exportPptxBuffer, parsePptxBuffer } from '../core/pptEngine';
import { detectDocumentKind } from '../utils/fileType';
import { downloadDataInBrowser, pickFilesInBrowser } from '../utils/filePicker';
import {
  clearLocalDraft,
  loadLocalDraft,
  loadRecentFiles,
  loadSession,
  loadSettings,
  pushRecentFile,
  removeRecentFile,
  saveLocalDraft,
  saveSession,
  saveSettings,
} from './draftStore';
import { deletePdfBlob, loadPdfBlob, savePdfBlob } from './idbStore';
import type {
  AppSettings,
  DocumentKind,
  HwpDocumentData,
  LanguageCode,
  MarkdownViewMode,
  OpenDocument,
  PdfAnnotation,
  PdfPageMeta,
  PptDocumentData,
  RecentFileEntry,
  ThemeMode,
} from '../types/document';

function uid(prefix = 'doc'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const autosaver = new DebouncedAutosaver(APP_CONFIG.autosaveDebounceMs);

interface AppState {
  documents: OpenDocument[];
  activeDocId: string | null;
  markdownViewMode: MarkdownViewMode;
  zoom: number;
  pdfEditing: boolean;
  settings: AppSettings;
  settingsOpen: boolean;
  commandPaletteOpen: boolean;
  findQuery: string;
  findCaseSensitive: boolean;
  recentFiles: RecentFileEntry[];
  toastMessage: string | null;
  toastFilePath: string | null;

  // Actions
  setMarkdownViewMode: (mode: MarkdownViewMode) => void;
  setZoom: (zoom: number) => void;
  setPdfEditing: (editing: boolean) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  setLanguage: (lang: LanguageCode) => void;
  setTheme: (theme: ThemeMode) => void;
  setFontSize: (fontSize: number) => void;
  toggleScanlines: () => void;
  toggleCat: () => void;
  setSettingsOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setFindQuery: (query: string) => void;
  setFindCaseSensitive: (caseSensitive: boolean) => void;
  toggleAutosave: () => void;
  showToast: (msg: string | null, filePath?: string | null) => void;

  setActiveDoc: (id: string | null) => void;
  closeDocument: (id: string) => void;
  closeOtherTabs: (id: string) => void;
  closeRightTabs: (id: string) => void;

  createNewMarkdown: () => void;
  createNewHwp: () => void;
  createNewPpt: () => void;

  openFromBytes: (fileName: string, filePath: string | null, data?: Uint8Array, text?: string) => Promise<void>;
  openFileViaDialog: () => Promise<void>;
  openRecentFile: (filePath: string) => Promise<void>;
  deleteRecentEntry: (filePath: string) => void;
  mergePdfsViaDialog: () => Promise<void>;

  updateMarkdownText: (docId: string, text: string) => void;
  updatePdfState: (docId: string, pages: PdfPageMeta[], annotations: PdfAnnotation[]) => void;
  updateHwpData: (docId: string, hwpData: HwpDocumentData) => void;
  updatePptData: (docId: string, pptData: PptDocumentData) => void;

  saveDocument: (docId: string, forceSaveAs?: boolean) => Promise<boolean>;
  printActiveDocument: () => Promise<void>;
  exportActiveAsPdf: () => Promise<void>;
  restoreSession: () => Promise<void>;
  undoActiveDocument: () => void;
  redoActiveDocument: () => void;
}

async function serializeDocumentForDisk(doc: OpenDocument): Promise<Uint8Array | string> {
  if (doc.kind === 'markdown') {
    return doc.markdownText ?? '';
  }
  if (doc.kind === 'pdf') {
    if (!doc.pdfBytes || !doc.pdfPages) throw new Error('Missing PDF payload');
    return applyPdfEdits(doc.pdfBytes, doc.pdfPages, doc.pdfAnnotations ?? []);
  }
  if (doc.kind === 'hwp') {
    if (!doc.hwpData) throw new Error('Missing HWP payload');
    return exportHwpxBuffer(doc.hwpData);
  }
  if (doc.kind === 'pptx') {
    if (!doc.pptData) throw new Error('Missing PPTX payload');
    return exportPptxBuffer(doc.pptData);
  }
  return '';
}

function getSaveFilters(kind: DocumentKind, currentName: string) {
  switch (kind) {
    case 'markdown':
      return [
        { name: 'Markdown', extensions: ['md', 'markdown', 'txt'] },
      ];
    case 'pdf':
      return [{ name: 'PDF Document', extensions: ['pdf'] }];
    case 'hwp':
      return [{ name: 'Hancom HWPX', extensions: ['hwpx'] }];
    case 'pptx':
      return [{ name: 'PowerPoint Presentation', extensions: ['pptx'] }];
    default:
      return [{ name: currentName, extensions: ['*'] }];
  }
}

type DocSnapshot = {
  markdownText?: string;
  pdfPages?: PdfPageMeta[];
  pdfAnnotations?: PdfAnnotation[];
  hwpData?: HwpDocumentData;
  pptData?: PptDocumentData;
};

const MAX_UNDO_HISTORY = 50;

export const useAppStore = create<AppState>((set, get) => {
  let isRestoring = false;
  const undoStacks = new Map<string, DocSnapshot[]>();
  const redoStacks = new Map<string, DocSnapshot[]>();
  let lastSnapshotAt = 0;
  let lastSnapshotDocId = '';

  const takeSnapshot = (doc: OpenDocument): DocSnapshot => ({
    markdownText: doc.markdownText,
    pdfPages: doc.pdfPages ? structuredClone(doc.pdfPages) : undefined,
    pdfAnnotations: doc.pdfAnnotations ? structuredClone(doc.pdfAnnotations) : undefined,
    hwpData: doc.hwpData ? structuredClone(doc.hwpData) : undefined,
    pptData: doc.pptData ? structuredClone(doc.pptData) : undefined,
  });

  const pushUndo = (doc: OpenDocument, coalesceMs = 0) => {
    const now = Date.now();
    const stack = undoStacks.get(doc.id) ?? [];
    if (
      coalesceMs > 0 &&
      lastSnapshotDocId === doc.id &&
      now - lastSnapshotAt < coalesceMs &&
      stack.length > 0
    ) {
      lastSnapshotAt = now;
      return;
    }
    stack.push(takeSnapshot(doc));
    if (stack.length > MAX_UNDO_HISTORY) stack.shift();
    undoStacks.set(doc.id, stack);
    redoStacks.set(doc.id, []);
    lastSnapshotAt = now;
    lastSnapshotDocId = doc.id;
  };

  const syncSession = () => {
    if (isRestoring) return;
    const { documents, activeDocId } = get();
    saveSession({
      activeDocId,
      tabs: documents.map((d) => ({
        id: d.id,
        name: d.name,
        path: d.path,
        kind: d.kind,
        isDirty: d.isDirty,
      })),
    });
  };

  const triggerAutosave = (docId: string) => {
    const state = get();
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) return;

    // Always persist lightweight local draft immediately for crash/restart recovery
    if (doc.kind === 'markdown' && doc.markdownText !== undefined) {
      saveLocalDraft(doc.id, doc.markdownText);
    } else if (doc.kind === 'hwp' && doc.hwpData) {
      saveLocalDraft(doc.id, JSON.stringify(doc.hwpData));
    } else if (doc.kind === 'pptx' && doc.pptData) {
      saveLocalDraft(doc.id, JSON.stringify(doc.pptData));
    } else if (doc.kind === 'pdf' && doc.pdfPages) {
      saveLocalDraft(
        doc.id,
        JSON.stringify({ pages: doc.pdfPages, annotations: doc.pdfAnnotations ?? [] })
      );
    }

    if (!state.settings.autosaveEnabled) return;

    autosaver.schedule(async () => {
      const latest = get().documents.find((d) => d.id === docId);
      if (!latest || !latest.path || !window.omniAPI) return;

      // HWP5 binary files shouldn't overwrite .hwp directly with .hwpx bytes on autosave
      if (latest.kind === 'hwp' && latest.path.toLowerCase().endsWith('.hwp')) {
        return;
      }

      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId ? { ...d, saveStatus: 'saving' } : d
        ),
      }));

      try {
        const payload = await serializeDocumentForDisk(latest);
        const res = await window.omniAPI.writeFile(latest.path, payload);
        if (res.ok) {
          clearLocalDraft(docId);
          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === docId
                ? { ...d, isDirty: false, saveStatus: 'saved', lastSavedAt: Date.now() }
                : d
            ),
          }));
        } else {
          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === docId ? { ...d, saveStatus: 'error' } : d
            ),
          }));
        }
      } catch {
        set((s) => ({
          documents: s.documents.map((d) =>
            d.id === docId ? { ...d, saveStatus: 'error' } : d
          ),
        }));
      }
    });
  };

  return {
    documents: [],
    activeDocId: null,
    markdownViewMode: 'split',
    zoom: 1,
    pdfEditing: false,
    settings: loadSettings(),
    settingsOpen: false,
    commandPaletteOpen: false,
    findQuery: '',
    findCaseSensitive: false,
    recentFiles: loadRecentFiles(),
    toastMessage: null,
    toastFilePath: null,

    setMarkdownViewMode: (mode) => set({ markdownViewMode: mode }),
    setZoom: (zoom) =>
      set({ zoom: Math.max(0.5, Math.min(2.5, Math.round(zoom * 100) / 100)) }),
    setPdfEditing: (pdfEditing) => set({ pdfEditing }),

    toggleSidebar: () =>
      set((s) => {
        const next = { ...s.settings, sidebarOpen: !s.settings.sidebarOpen };
        saveSettings(next);
        return { settings: next };
      }),

    setLanguage: (lang) =>
      set((s) => {
        const next = { ...s.settings, language: lang };
        saveSettings(next);
        return { settings: next };
      }),

    setTheme: (theme) =>
      set((s) => {
        const next = { ...s.settings, theme };
        saveSettings(next);
        return { settings: next };
      }),

    setSidebarWidth: (width) =>
      set((s) => {
        const clamped = Math.max(200, Math.min(420, Math.round(width)));
        const next = { ...s.settings, sidebarWidth: clamped };
        saveSettings(next);
        return { settings: next };
      }),

    setFontSize: (fontSize) =>
      set((s) => {
        const clamped = Math.max(12, Math.min(22, Math.round(fontSize)));
        const next = { ...s.settings, fontSize: clamped };
        saveSettings(next);
        return { settings: next };
      }),

    toggleScanlines: () =>
      set((s) => {
        const next = { ...s.settings, scanlinesEnabled: !s.settings.scanlinesEnabled };
        saveSettings(next);
        return { settings: next };
      }),

    toggleCat: () =>
      set((s) => {
        const next = { ...s.settings, catEnabled: !s.settings.catEnabled };
        saveSettings(next);
        return { settings: next };
      }),

    setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    setFindQuery: (findQuery) => set({ findQuery }),
    setFindCaseSensitive: (findCaseSensitive) => set({ findCaseSensitive }),

    toggleAutosave: () =>
      set((s) => {
        const next = { ...s.settings, autosaveEnabled: !s.settings.autosaveEnabled };
        saveSettings(next);
        return { settings: next };
      }),

    showToast: (msg, filePath = null) => {
      set({ toastMessage: msg, toastFilePath: msg ? filePath : null });
      if (msg) {
        setTimeout(() => {
          if (get().toastMessage === msg) {
            set({ toastMessage: null, toastFilePath: null });
          }
        }, 4500);
      }
    },

    setActiveDoc: (id) => {
      set({ activeDocId: id });
      syncSession();
    },

    closeDocument: (id) => {
      void deletePdfBlob(id);
      set((s) => {
        clearLocalDraft(id);
        const remaining = s.documents.filter((d) => d.id !== id);
        const nextActive =
          s.activeDocId === id
            ? remaining.length > 0
              ? remaining[remaining.length - 1].id
              : null
            : s.activeDocId;
        return { documents: remaining, activeDocId: nextActive };
      });
      syncSession();
    },

    closeOtherTabs: (id) => {
      set((s) => {
        const target = s.documents.find((d) => d.id === id);
        if (!target) return s;
        for (const d of s.documents) {
          if (d.id !== id) {
            clearLocalDraft(d.id);
            void deletePdfBlob(d.id);
          }
        }
        return { documents: [target], activeDocId: target.id };
      });
      syncSession();
    },

    closeRightTabs: (id) => {
      set((s) => {
        const idx = s.documents.findIndex((d) => d.id === id);
        if (idx === -1) return s;
        const kept = s.documents.slice(0, idx + 1);
        const removed = s.documents.slice(idx + 1);
        for (const d of removed) {
          clearLocalDraft(d.id);
          void deletePdfBlob(d.id);
        }
        const stillActive = kept.some((d) => d.id === s.activeDocId);
        return {
          documents: kept,
          activeDocId: stillActive ? s.activeDocId : id,
        };
      });
      syncSession();
    },

    createNewMarkdown: () => {
      const id = uid('md');
      const initialText =
        '# OMNI//EDITER Markdown\n\n좌측 에디터에서 작성하면 우측 프리뷰에 실시간 반영됩니다.\n\n- **실시간 자동저장** 지원\n- 수식 지원: $E = mc^2$\n- 코드 하이라이팅 지원\n\n```ts\nconst studio = "OMNI//EDITER";\nconsole.log(studio);\n```\n';
      const doc: OpenDocument = {
        id,
        name: 'untitled.md',
        path: null,
        kind: 'markdown',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        markdownText: initialText,
      };
      saveLocalDraft(id, initialText);
      set((s) => ({
        documents: [...s.documents, doc],
        activeDocId: id,
        markdownViewMode: 'split',
      }));
      syncSession();
    },

    createNewHwp: () => {
      const id = uid('hwp');
      const hwpData = createDefaultHwpDocument('새 한글 문서');
      const doc: OpenDocument = {
        id,
        name: '새문서.hwpx',
        path: null,
        kind: 'hwp',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        hwpData,
      };
      saveLocalDraft(id, JSON.stringify(hwpData));
      set((s) => ({ documents: [...s.documents, doc], activeDocId: id }));
      syncSession();
    },

    createNewPpt: () => {
      const id = uid('ppt');
      const pptData = createDefaultPptDocument('OMNI//DECK 프레젠테이션');
      const doc: OpenDocument = {
        id,
        name: 'presentation.pptx',
        path: null,
        kind: 'pptx',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        pptData,
      };
      saveLocalDraft(id, JSON.stringify(pptData));
      set((s) => ({ documents: [...s.documents, doc], activeDocId: id }));
      syncSession();
    },

    openFromBytes: async (fileName, filePath, data, text) => {
      try {
        if (filePath) {
          const existing = get().documents.find((d) => d.path === filePath);
          if (existing) {
            set({ activeDocId: existing.id });
            return;
          }
        }

        const safeBytes = data ? new Uint8Array(data) : undefined;
        const kind = detectDocumentKind(fileName);
        const id = uid(kind);
        let newDoc: OpenDocument;

        if (kind === 'markdown') {
          const decoded =
            text ?? (safeBytes ? new TextDecoder('utf-8').decode(safeBytes) : '');
          newDoc = {
            id,
            name: fileName,
            path: filePath,
            kind,
            isDirty: false,
            saveStatus: 'saved',
            lastSavedAt: Date.now(),
            markdownText: decoded,
          };
        } else if (kind === 'pdf') {
          if (!safeBytes) return;
          const pdfPages = await inspectPdfPages(safeBytes);
          newDoc = {
            id,
            name: fileName,
            path: filePath,
            kind,
            isDirty: false,
            saveStatus: 'saved',
            lastSavedAt: Date.now(),
            pdfBytes: safeBytes,
            pdfPages,
            pdfAnnotations: [],
          };
        } else if (kind === 'hwp') {
          if (!safeBytes) return;
          const hwpData = await parseHwpBuffer(safeBytes, fileName);
          newDoc = {
            id,
            name: fileName,
            path: filePath,
            kind,
            isDirty: false,
            saveStatus: 'saved',
            lastSavedAt: Date.now(),
            hwpData,
          };
        } else {
          if (!safeBytes) return;
          const pptData = await parsePptxBuffer(safeBytes, fileName);
          newDoc = {
            id,
            name: fileName,
            path: filePath,
            kind: 'pptx',
            isDirty: false,
            saveStatus: 'saved',
            lastSavedAt: Date.now(),
            pptData,
          };
        }

        if (kind === 'pdf' && safeBytes && (!filePath || !window.omniAPI)) {
          void savePdfBlob(id, safeBytes);
        }

        let updatedRecent = get().recentFiles;
        if (filePath) {
          updatedRecent = pushRecentFile({
            path: filePath,
            name: fileName,
            kind,
            lastOpenedAt: Date.now(),
          });
        }

        set((s) => ({
          documents: [...s.documents, newDoc],
          activeDocId: id,
          recentFiles: updatedRecent,
        }));
        syncSession();
      } catch (err) {
        get().showToast(
          err instanceof Error ? err.message : '파일을 열 수 없습니다.'
        );
      }
    },

    openFileViaDialog: async () => {
      try {
        if (window.omniAPI) {
          const res = await window.omniAPI.openFileDialog();
          if (!res.canceled && res.fileName) {
            await get().openFromBytes(
              res.fileName,
              res.filePath ?? null,
              res.data,
              res.text
            );
          }
          return;
        }
        const files = await pickFilesInBrowser('.md,.markdown,.txt,.pdf,.hwp,.hwpx,.pptx', false);
        const file = files[0];
        if (!file) return;
        const buf = new Uint8Array(await file.arrayBuffer());
        await get().openFromBytes(file.name, null, buf);
      } catch (err) {
        get().showToast(
          err instanceof Error ? err.message : '파일 열기 중 오류가 발생했습니다.'
        );
      }
    },

    openRecentFile: async (filePath) => {
      if (!window.omniAPI) return;
      const res = await window.omniAPI.readFile(filePath);
      if (!res.canceled && res.fileName) {
        await get().openFromBytes(
          res.fileName,
          res.filePath ?? filePath,
          res.data,
          res.text
        );
      }
    },

    deleteRecentEntry: (filePath) => {
      set({ recentFiles: removeRecentFile(filePath) });
    },

    mergePdfsViaDialog: async () => {
      let buffers: Uint8Array[] = [];

      if (window.omniAPI) {
        const res = await window.omniAPI.openMultiplePdfDialog();
        if (res.canceled || res.files.length === 0) return;
        buffers = res.files.map((f) => new Uint8Array(f.data));
      } else {
        const files = await pickFilesInBrowser('.pdf', true);
        if (files.length === 0) return;
        buffers = await Promise.all(
          files.map(async (f) => new Uint8Array(await f.arrayBuffer()))
        );
      }

      const mergedBytes = await mergePdfBuffers(buffers);
      const pdfPages = await inspectPdfPages(mergedBytes);
      const id = uid('pdf-merged');
      void savePdfBlob(id, mergedBytes);
      const doc: OpenDocument = {
        id,
        name: `merged-${new Date().toISOString().slice(0, 10)}.pdf`,
        path: null,
        kind: 'pdf',
        isDirty: true,
        saveStatus: 'unsaved',
        lastSavedAt: null,
        pdfBytes: mergedBytes,
        pdfPages,
        pdfAnnotations: [],
      };

      set((s) => ({
        documents: [...s.documents, doc],
        activeDocId: id,
      }));
      syncSession();
      get().showToast(`PDF ${buffers.length}개 병합 완료`);
    },

    updateMarkdownText: (docId, text) => {
      const prev = get().documents.find((d) => d.id === docId);
      if (prev) pushUndo(prev, 600);
      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId
            ? { ...d, markdownText: text, isDirty: true, saveStatus: 'unsaved' }
            : d
        ),
      }));
      triggerAutosave(docId);
    },

    updatePdfState: (docId, pages, annotations) => {
      const prev = get().documents.find((d) => d.id === docId);
      if (prev) pushUndo(prev, 450);
      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId
            ? {
                ...d,
                pdfPages: pages,
                pdfAnnotations: annotations,
                isDirty: true,
                saveStatus: 'unsaved',
              }
            : d
        ),
      }));
      triggerAutosave(docId);
    },

    updateHwpData: (docId, hwpData) => {
      const prev = get().documents.find((d) => d.id === docId);
      if (prev) pushUndo(prev, 500);
      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId
            ? { ...d, hwpData, isDirty: true, saveStatus: 'unsaved' }
            : d
        ),
      }));
      triggerAutosave(docId);
    },

    updatePptData: (docId, pptData) => {
      const prev = get().documents.find((d) => d.id === docId);
      if (prev) pushUndo(prev, 500);
      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId
            ? { ...d, pptData, isDirty: true, saveStatus: 'unsaved' }
            : d
        ),
      }));
      triggerAutosave(docId);
    },

    saveDocument: async (docId, forceSaveAs = false) => {
      const doc = get().documents.find((d) => d.id === docId);
      if (!doc) return false;

      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === docId ? { ...d, saveStatus: 'saving' } : d
        ),
      }));

      try {
        const payload = await serializeDocumentForDisk(doc);
        const mustSaveAs =
          forceSaveAs ||
          !doc.path ||
          (doc.kind === 'hwp' && doc.path.toLowerCase().endsWith('.hwp'));

        if (window.omniAPI) {
          if (!mustSaveAs && doc.path) {
            const res = await window.omniAPI.writeFile(doc.path, payload);
            if (!res.ok) throw new Error(res.error);
            clearLocalDraft(docId);
            set((s) => ({
              documents: s.documents.map((d) =>
                d.id === docId
                  ? { ...d, isDirty: false, saveStatus: 'saved', lastSavedAt: Date.now() }
                  : d
              ),
            }));
            get().showToast(`${doc.name}`, doc.path);
            return true;
          }

          const targetName =
            doc.kind === 'hwp' && doc.name.toLowerCase().endsWith('.hwp')
              ? doc.name.replace(/\.hwp$/i, '.hwpx')
              : doc.name;

          const res = await window.omniAPI.saveFileAs(
            targetName,
            getSaveFilters(doc.kind, targetName),
            payload
          );

          if (res.canceled) {
            set((s) => ({
              documents: s.documents.map((d) =>
                d.id === docId ? { ...d, saveStatus: d.isDirty ? 'unsaved' : 'saved' } : d
              ),
            }));
            return false;
          }

          if (res.error) throw new Error(res.error);

          clearLocalDraft(docId);
          const nextPath = res.filePath ?? doc.path;
          if (nextPath) {
            void deletePdfBlob(docId);
          }
          const nextName = res.fileName ?? doc.name;
          const updatedRecent = nextPath
            ? pushRecentFile({
                path: nextPath,
                name: nextName,
                kind: doc.kind,
                lastOpenedAt: Date.now(),
              })
            : get().recentFiles;

          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === docId
                ? {
                    ...d,
                    path: nextPath,
                    name: nextName,
                    isDirty: false,
                    saveStatus: 'saved',
                    lastSavedAt: Date.now(),
                  }
                : d
            ),
            recentFiles: updatedRecent,
          }));
          syncSession();
          get().showToast(`${nextName}`, nextPath ?? null);
          return true;
        }

        downloadDataInBrowser(payload, doc.name);
        set((s) => ({
          documents: s.documents.map((d) =>
            d.id === docId
              ? { ...d, isDirty: false, saveStatus: 'saved', lastSavedAt: Date.now() }
              : d
          ),
        }));
        return true;
      } catch {
        set((s) => ({
          documents: s.documents.map((d) =>
            d.id === docId ? { ...d, saveStatus: 'error' } : d
          ),
        }));
        return false;
      }
    },

    printActiveDocument: async () => {
      if (window.omniAPI) {
        await window.omniAPI.printDocument();
      } else {
        window.print();
      }
    },

    exportActiveAsPdf: async () => {
      const doc = get().documents.find((d) => d.id === get().activeDocId);
      if (!doc) return;
      if (window.omniAPI) {
        const res = await window.omniAPI.printToPdf(doc.name);
        if (!res.canceled && !res.error) {
          get().showToast(`PDF: ${res.fileName ?? ''}`, res.filePath ?? null);
        }
      } else {
        window.print();
      }
    },

    restoreSession: async () => {
      const saved = loadSession();
      if (!saved || saved.tabs.length === 0) return;

      isRestoring = true;
      try {
        const restoredDocs: OpenDocument[] = [];
        for (const tab of saved.tabs) {
          const draft = loadLocalDraft(tab.id);

          if (tab.path && window.omniAPI) {
            const res = await window.omniAPI.readFile(tab.path);
            if (!res.canceled && res.fileName) {
              if (tab.kind === 'markdown') {
                restoredDocs.push({
                  id: tab.id,
                  name: res.fileName,
                  path: tab.path,
                  kind: 'markdown',
                  isDirty: tab.isDirty && draft !== null,
                  saveStatus: tab.isDirty && draft !== null ? 'unsaved' : 'saved',
                  lastSavedAt: Date.now(),
                  markdownText: draft ?? res.text ?? '',
                });
              } else if (tab.kind === 'pdf' && res.data) {
                const bytes = new Uint8Array(res.data);
                let pdfPages = await inspectPdfPages(bytes);
                let pdfAnnotations: PdfAnnotation[] = [];
                if (draft) {
                  try {
                    const parsed = JSON.parse(draft) as {
                      pages?: PdfPageMeta[];
                      annotations?: PdfAnnotation[];
                    };
                    if (parsed.pages) pdfPages = parsed.pages;
                    if (parsed.annotations) pdfAnnotations = parsed.annotations;
                  } catch {
                    // Ignore invalid draft
                  }
                }
                restoredDocs.push({
                  id: tab.id,
                  name: res.fileName,
                  path: tab.path,
                  kind: 'pdf',
                  isDirty: tab.isDirty && draft !== null,
                  saveStatus: tab.isDirty && draft !== null ? 'unsaved' : 'saved',
                  lastSavedAt: Date.now(),
                  pdfBytes: bytes,
                  pdfPages,
                  pdfAnnotations,
                });
              } else if (tab.kind === 'hwp' && res.data) {
                let hwpData = await parseHwpBuffer(new Uint8Array(res.data), res.fileName);
                if (draft) {
                  try {
                    hwpData = JSON.parse(draft) as HwpDocumentData;
                  } catch {
                    // Ignore
                  }
                }
                restoredDocs.push({
                  id: tab.id,
                  name: res.fileName,
                  path: tab.path,
                  kind: 'hwp',
                  isDirty: tab.isDirty && draft !== null,
                  saveStatus: tab.isDirty && draft !== null ? 'unsaved' : 'saved',
                  lastSavedAt: Date.now(),
                  hwpData,
                });
              } else if (tab.kind === 'pptx' && res.data) {
                let pptData = await parsePptxBuffer(new Uint8Array(res.data), res.fileName);
                if (draft) {
                  try {
                    pptData = JSON.parse(draft) as PptDocumentData;
                  } catch {
                    // Ignore
                  }
                }
                restoredDocs.push({
                  id: tab.id,
                  name: res.fileName,
                  path: tab.path,
                  kind: 'pptx',
                  isDirty: tab.isDirty && draft !== null,
                  saveStatus: tab.isDirty && draft !== null ? 'unsaved' : 'saved',
                  lastSavedAt: Date.now(),
                  pptData,
                });
              }
            }
          } else if (tab.kind === 'pdf') {
            const bytes = await loadPdfBlob(tab.id);
            if (bytes) {
              let pdfPages = await inspectPdfPages(bytes);
              let pdfAnnotations: PdfAnnotation[] = [];
              if (draft) {
                try {
                  const parsed = JSON.parse(draft) as {
                    pages?: PdfPageMeta[];
                    annotations?: PdfAnnotation[];
                  };
                  if (parsed.pages) pdfPages = parsed.pages;
                  if (parsed.annotations) pdfAnnotations = parsed.annotations;
                } catch {
                  // Ignore invalid draft
                }
              }
              restoredDocs.push({
                id: tab.id,
                name: tab.name,
                path: null,
                kind: 'pdf',
                isDirty: tab.isDirty,
                saveStatus: tab.isDirty ? 'unsaved' : 'saved',
                lastSavedAt: null,
                pdfBytes: bytes,
                pdfPages,
                pdfAnnotations,
              });
            }
          } else if (draft !== null) {
            if (tab.kind === 'markdown') {
              restoredDocs.push({
                id: tab.id,
                name: tab.name,
                path: null,
                kind: 'markdown',
                isDirty: tab.isDirty,
                saveStatus: tab.isDirty ? 'unsaved' : 'saved',
                lastSavedAt: null,
                markdownText: draft,
              });
            } else if (tab.kind === 'hwp') {
              try {
                restoredDocs.push({
                  id: tab.id,
                  name: tab.name,
                  path: null,
                  kind: 'hwp',
                  isDirty: tab.isDirty,
                  saveStatus: tab.isDirty ? 'unsaved' : 'saved',
                  lastSavedAt: null,
                  hwpData: JSON.parse(draft) as HwpDocumentData,
                });
              } catch {
                // Ignore
              }
            } else if (tab.kind === 'pptx') {
              try {
                restoredDocs.push({
                  id: tab.id,
                  name: tab.name,
                  path: null,
                  kind: 'pptx',
                  isDirty: tab.isDirty,
                  saveStatus: tab.isDirty ? 'unsaved' : 'saved',
                  lastSavedAt: null,
                  pptData: JSON.parse(draft) as PptDocumentData,
                });
              } catch {
                // Ignore
              }
            }
          }
        }

        if (restoredDocs.length > 0) {
          const validActive = restoredDocs.some((d) => d.id === saved.activeDocId)
            ? saved.activeDocId
            : restoredDocs[0].id;
          set((s) => {
            const existingPaths = new Set(s.documents.map((d) => d.path).filter(Boolean));
            const uniqueRestored = restoredDocs.filter(
              (d) => !d.path || !existingPaths.has(d.path)
            );
            const merged = [...uniqueRestored, ...s.documents];
            return {
              documents: merged,
              activeDocId: s.activeDocId ?? validActive,
            };
          });
        }
      } finally {
        isRestoring = false;
        syncSession();
      }
    },

    undoActiveDocument: () => {
      const { activeDocId, documents } = get();
      if (!activeDocId) return;
      const doc = documents.find((d) => d.id === activeDocId);
      if (!doc) return;
      const stack = undoStacks.get(doc.id);
      if (!stack || stack.length === 0) return;

      const prevSnap = stack.pop()!;
      const redo = redoStacks.get(doc.id) ?? [];
      redo.push(takeSnapshot(doc));
      redoStacks.set(doc.id, redo);
      lastSnapshotAt = 0;

      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                ...prevSnap,
                isDirty: true,
                saveStatus: 'unsaved',
              }
            : d
        ),
      }));
      triggerAutosave(doc.id);
    },

    redoActiveDocument: () => {
      const { activeDocId, documents } = get();
      if (!activeDocId) return;
      const doc = documents.find((d) => d.id === activeDocId);
      if (!doc) return;
      const redo = redoStacks.get(doc.id);
      if (!redo || redo.length === 0) return;

      const nextSnap = redo.pop()!;
      const stack = undoStacks.get(doc.id) ?? [];
      stack.push(takeSnapshot(doc));
      undoStacks.set(doc.id, stack);
      lastSnapshotAt = 0;

      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                ...nextSnap,
                isDirty: true,
                saveStatus: 'unsaved',
              }
            : d
        ),
      }));
      triggerAutosave(doc.id);
    },
  };
});
