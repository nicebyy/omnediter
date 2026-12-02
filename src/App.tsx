import React, { useEffect } from 'react';
import { CyberCat } from './components/CyberCat';
import { EmptyState } from './components/EmptyState';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TopBar } from './components/TopBar';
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
    settings,
    toastMessage,
    openFromBytes,
    openFileViaDialog,
    saveDocument,
    printActiveDocument,
  } = useAppStore();

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  // Global keyboard shortcuts (Ctrl+S, Ctrl+O, Ctrl+P)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeDocId) void saveDocument(activeDocId, e.shiftKey);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void openFileViaDialog();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void printActiveDocument();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDocId, openFileViaDialog, printActiveDocument, saveDocument]);

  // Global drag-and-drop file opener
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
        settings.scanlinesEnabled ? 'cyber-scanlines' : ''
      }`}
    >
      <TopBar />
      <Sidebar />

      <main
        className={`h-[calc(100vh-4.75rem)] mt-12 transition-all duration-200 ${
          settings.sidebarOpen ? 'ml-64' : 'ml-0'
        }`}
      >
        {!activeDoc && <EmptyState />}
        {activeDoc?.kind === 'markdown' && <MarkdownView doc={activeDoc} />}
        {activeDoc?.kind === 'pdf' && <PdfView doc={activeDoc} />}
        {activeDoc?.kind === 'hwp' && <HwpView doc={activeDoc} />}
        {activeDoc?.kind === 'pptx' && <PptView doc={activeDoc} />}
      </main>

      <StatusBar />
      <CyberCat />

      {toastMessage && (
        <div className="no-print fixed right-5 bottom-10 z-50 rounded-lg border border-[#00f3ff] bg-[#0a0f1d]/95 px-4 py-2 font-mono text-xs text-[#00f3ff] shadow-[0_0_20px_rgba(0,243,255,0.3)]">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default App;
