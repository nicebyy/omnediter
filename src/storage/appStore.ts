import { create } from 'zustand';
import { APP_CONFIG } from '../constants/config';
import { DebouncedAutosaver } from '../core/autosave';
import { createDefaultHwpDocument, exportHwpxBuffer, parseHwpBuffer } from '../core/hwpEngine';
import { applyPdfEdits, inspectPdfPages, mergePdfBuffers } from '../core/pdfEngine';
import { createDefaultPptDocument, exportPptxBuffer, parsePptxBuffer } from '../core/pptEngine';
import { detectDocumentKind } from '../utils/fileType';
import {
  clearLocalDraft,
  loadRecentFiles,
  loadSettings,
  pushRecentFile,
  removeRecentFile,
  saveLocalDraft,
  saveSettings,
} from './draftStore';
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
} from '../types/document';

function uid(prefix = 'doc'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const autosaver = new DebouncedAutosaver(APP_CONFIG.autosaveDebounceMs);

interface AppState {
  documents: OpenDocument[];
  activeDocId: string | null;
  markdownViewMode: MarkdownViewMode;
  settings: AppSettings;
  recentFiles: RecentFileEntry[];
  toastMessage: string | null;

  // Actions
  setMarkdownViewMode: (mode: MarkdownViewMode) => void;
  toggleSidebar: () => void;
  setLanguage: (lang: LanguageCode) => void;
  toggleAutosave: () => void;
  showToast: (msg: string | null) => void;

  setActiveDoc: (id: string) => void;
  closeDocument: (id: string) => void;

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

export const useAppStore = create<AppState>((set, get) => {
  const triggerAutosave = (docId: string) => {
    const state = get();
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) return;

    // Always persist lightweight local draft immediately for crash recovery
    if (doc.kind === 'markdown' && doc.markdownText !== undefined) {
      saveLocalDraft(doc.id, doc.markdownText);
    } else if (doc.kind === 'hwp' && doc.hwpData) {
      saveLocalDraft(doc.id, JSON.stringify(doc.hwpData));
    } else if (doc.kind === 'pptx' && doc.pptData) {
      saveLocalDraft(doc.id, JSON.stringify(doc.pptData));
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
    settings: loadSettings(),
    recentFiles: loadRecentFiles(),
    toastMessage: null,

    setMarkdownViewMode: (mode) => set({ markdownViewMode: mode }),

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

    toggleAutosave: () =>
      set((s) => {
        const next = { ...s.settings, autosaveEnabled: !s.settings.autosaveEnabled };
        saveSettings(next);
        return { settings: next };
      }),

    showToast: (msg) => {
      set({ toastMessage: msg });
      if (msg) {
        setTimeout(() => {
          if (get().toastMessage === msg) {
            set({ toastMessage: null });
          }
        }, 3200);
      }
    },

    setActiveDoc: (id) => set({ activeDocId: id }),

    closeDocument: (id) =>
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
      }),

    createNewMarkdown: () => {
      const id = uid('md');
      const doc: OpenDocument = {
        id,
        name: 'untitled.md',
        path: null,
        kind: 'markdown',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        markdownText:
          '# OMNI//EDITER Markdown\n\n좌측 에디터에서 작성하면 우측 프리뷰에 실시간 반영됩니다.\n\n- **실시간 자동저장** 지원\n- 수식 지원: $E = mc^2$\n- 코드 하이라이팅 지원\n\n```ts\nconst studio = "OMNI//EDITER";\nconsole.log(studio);\n```\n',
      };
      set((s) => ({
        documents: [...s.documents, doc],
        activeDocId: id,
        markdownViewMode: 'split',
      }));
    },

    createNewHwp: () => {
      const id = uid('hwp');
      const doc: OpenDocument = {
        id,
        name: '새문서.hwpx',
        path: null,
        kind: 'hwp',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        hwpData: createDefaultHwpDocument('새 한글 문서'),
      };
      set((s) => ({ documents: [...s.documents, doc], activeDocId: id }));
    },

    createNewPpt: () => {
      const id = uid('ppt');
      const doc: OpenDocument = {
        id,
        name: 'presentation.pptx',
        path: null,
        kind: 'pptx',
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: null,
        pptData: createDefaultPptDocument('OMNI//DECK 프레젠테이션'),
      };
      set((s) => ({ documents: [...s.documents, doc], activeDocId: id }));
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
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.md,.markdown,.txt,.pdf,.hwp,.hwpx,.pptx';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const buf = new Uint8Array(await file.arrayBuffer());
          await get().openFromBytes(file.name, null, buf);
        };
        input.click();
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
        buffers = res.files.map((f) => f.data);
      } else {
        const files = await new Promise<File[]>((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.pdf';
          input.multiple = true;
          input.onchange = () => resolve(Array.from(input.files ?? []));
          input.click();
        });
        if (files.length === 0) return;
        buffers = await Promise.all(
          files.map(async (f) => new Uint8Array(await f.arrayBuffer()))
        );
      }

      const mergedBytes = await mergePdfBuffers(buffers);
      const pdfPages = await inspectPdfPages(mergedBytes);
      const id = uid('pdf-merged');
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
      get().showToast(`PDF ${buffers.length}개 병합 완료`);
    },

    updateMarkdownText: (docId, text) => {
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
          return true;
        }

        // Browser fallback download
        const blob =
          typeof payload === 'string'
            ? new Blob([payload], { type: 'text/plain;charset=utf-8' })
            : new Blob([payload as BlobPart], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.name;
        a.click();
        URL.revokeObjectURL(url);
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
          get().showToast(`PDF 내보내기 완료: ${res.fileName ?? ''}`);
        }
      } else {
        window.print();
      }
    },
  };
});
