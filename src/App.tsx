import React, { useEffect, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { CyberCat } from './components/CyberCat';
import { EmptyState } from './components/EmptyState';
import { FindReplaceBar } from './components/FindReplaceBar';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TopBar } from './components/TopBar';
import { translate } from './locales';
import { useAppStore } from './storage/appStore';
import { isSupportedFile } from './utils/fileType';
import { HwpView } from './views/HwpView';
import { MarkdownView } from './views/MarkdownView';
import { PdfView } from './views/PdfView';
import { PptView } from './views/PptView';

export const App: React.FC = () => {
  const {
    documents,
    activeDocId,
    markdownViewMode,
    zoom,
    pdfEditing,
    settings,
    commandPaletteOpen,
    toastMessage,
    toastFilePath,
    showToast,
    setZoom,
    setActiveDoc,
    closeDocument,
    toggleSidebar,
    setSettingsOpen,
    setCommandPaletteOpen,
    openFromBytes,
    openFileViaDialog,
    openRecentFile,
    saveDocument,
    printActiveDocument,
    restoreSession,
    undoActiveDocument,
    redoActiveDocument,
  } = useAppStore();

  const [findOpen, setFindOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [zoomHudVisible, setZoomHudVisible] = useState(false);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  const canReplace = Boolean(
    activeDoc &&
      !(activeDoc.kind === 'markdown' && markdownViewMode === 'preview') &&
      !(activeDoc.kind === 'pdf' && !pdfEditing)
  );

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.classList.toggle('dark', settings.theme !== 'white');
  }, [settings.theme]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    if (!canReplace && showReplace) {
      setShowReplace(false);
    }
  }, [canReplace, showReplace]);

  useEffect(() => {
    const onOpenFind = () => {
      if (!activeDocId) return;
      setFindOpen(true);
      setShowReplace(false);
    };
    const onOpenReplace = () => {
      if (!activeDocId) return;
      setFindOpen(true);
      if (canReplace) setShowReplace(true);
    };
    window.addEventListener('omni:open-find', onOpenFind);
    window.addEventListener('omni:open-replace', onOpenReplace);
    return () => {
      window.removeEventListener('omni:open-find', onOpenFind);
      window.removeEventListener('omni:open-replace', onOpenReplace);
    };
  }, [activeDocId, canReplace]);

  // Listen for files opened directly from OS / CLI
  useEffect(() => {
    if (!window.omniAPI?.onFileOpenedFromOS) return;
    return window.omniAPI.onFileOpenedFromOS((filePath) => {
      void openRecentFile(filePath);
    });
  }, [openRecentFile]);

  const triggerZoomHud = (nextZoom: number) => {
    setZoom(nextZoom);
    setZoomHudVisible(true);
    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => setZoomHudVisible(false), 1400);
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if ((key === 'k' && !e.shiftKey) || (e.shiftKey && key === 'p')) {
        const target = e.target as HTMLElement | null;
        if (key === 'k' && target?.closest('.cm-editor')) return;
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (key === 's') {
        e.preventDefault();
        if (activeDocId) void saveDocument(activeDocId, e.shiftKey);
      } else if (key === 'o') {
        e.preventDefault();
        void openFileViaDialog();
      } else if (key === 'p') {
        e.preventDefault();
        void printActiveDocument();
      } else if (key === 'b') {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.cm-editor')) return;
        e.preventDefault();
        toggleSidebar();
      } else if (key === '0') {
        e.preventDefault();
        triggerZoomHud(1);
      } else if (key === 'w') {
        e.preventDefault();
        if (activeDoc) {
          if (!activeDoc.isDirty || window.confirm(`"${activeDoc.name}" 저장하지 않은 변경사항을 닫을까요?`)) {
            closeDocument(activeDoc.id);
          }
        }
      } else if (e.key === 'Tab' && documents.length > 1 && activeDocId) {
        e.preventDefault();
        const idx = documents.findIndex((d) => d.id === activeDocId);
        const nextIdx = e.shiftKey
          ? (idx - 1 + documents.length) % documents.length
          : (idx + 1) % documents.length;
        setActiveDoc(documents[nextIdx].id);
      } else if (key === 'f') {
        e.preventDefault();
        if (activeDocId) {
          setFindOpen(true);
          setShowReplace(false);
        }
      } else if (key === 'z' && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.cm-editor')) return;
        e.preventDefault();
        undoActiveDocument();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.cm-editor')) return;
        e.preventDefault();
        redoActiveDocument();
      } else if (key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (key === 'r') {
        e.preventDefault();
        if (activeDocId && canReplace) {
          setFindOpen(true);
          setShowReplace(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDoc,
    activeDocId,
    canReplace,
    closeDocument,
    commandPaletteOpen,
    documents,
    openFileViaDialog,
    printActiveDocument,
    redoActiveDocument,
    saveDocument,
    setActiveDoc,
    setCommandPaletteOpen,
    setSettingsOpen,
    toggleSidebar,
    undoActiveDocument,
  ]);

  // Global Ctrl + Mouse Wheel Zoom with transient top-right HUD
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY === 0) return;
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      const current = useAppStore.getState().zoom;
      triggerZoomHud(current + delta);
    };

    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    };
  }, []);

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      if (!isSupportedFile(file.name)) continue;
      const buf = new Uint8Array(await file.arrayBuffer());
      const electronPath = (file as File & { path?: string }).path ?? null;
      await openFromBytes(file.name, electronPath, buf);
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDrop(e)}
      className={`relative h-screen w-screen overflow-hidden bg-[#05070e] text-slate-100 ${
        settings.theme === 'cyberpunk' && settings.scanlinesEnabled ? 'cyber-scanlines' : ''
      }`}
    >
      <TopBar />
      <Sidebar />
      <SettingsModal />
      <CommandPalette />
      <FindReplaceBar
        open={findOpen}
        showReplace={showReplace}
        canReplace={canReplace}
        onToggleReplace={setShowReplace}
        onClose={() => setFindOpen(false)}
      />

      {/* Transient Top-Right Zoom HUD (visible only while zooming) */}
      {zoomHudVisible && (
        <div className="no-print fixed top-28 right-6 z-50 rounded-lg border border-[#00f3ff]/60 bg-[#0a0f1d]/95 px-3 py-1.5 font-mono text-xs font-bold text-[#00f3ff] shadow-[0_0_18px_rgba(0,243,255,0.3)] backdrop-blur-md">
          {Math.round(zoom * 100)}%
        </div>
      )}

      <main
        style={{
          marginLeft: settings.sidebarOpen ? settings.sidebarWidth : 0,
          ...(activeDoc && activeDoc.kind !== 'pdf'
            ? ({ zoom } as React.CSSProperties)
            : {}),
        }}
        className="mt-12 h-[calc(100vh-4.75rem)]"
      >
        {!activeDoc && <EmptyState />}
        {activeDoc?.kind === 'markdown' && <MarkdownView doc={activeDoc} />}
        {activeDoc?.kind === 'pdf' && <PdfView doc={activeDoc} />}
        {activeDoc?.kind === 'hwp' && <HwpView doc={activeDoc} />}
        {activeDoc?.kind === 'pptx' && <PptView doc={activeDoc} />}
      </main>

      <StatusBar />
      {settings.catEnabled && <CyberCat />}

      {toastMessage && (
        <div
          onClick={() => {
            if (toastFilePath && window.omniAPI?.showItemInFolder) {
              void window.omniAPI.showItemInFolder(toastFilePath);
              showToast(null);
            }
          }}
          className={`no-print fixed top-14 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-[#00f3ff]/60 bg-[#0a0f1d]/95 px-3.5 py-2.5 font-mono text-xs text-[#00f3ff] shadow-[0_0_24px_rgba(0,243,255,0.28)] backdrop-blur-md ${
            toastFilePath ? 'cursor-pointer hover:border-[#00f3ff] hover:bg-[#0c1322]' : ''
          }`}
        >
          {toastFilePath && <FolderOpen className="h-4 w-4 shrink-0 text-[#00ff9d]" />}
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{toastMessage}</div>
            {toastFilePath && (
              <div className="mt-0.5 text-[10px] text-[#00ff9d]">
                {translate(settings.language, 'common.openFolder')}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showToast(null);
            }}
            className="rounded p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
