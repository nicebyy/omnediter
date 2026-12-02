import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileCode2,
  FileDown,
  FilePlus2,
  FileText,
  Files,
  FolderOpen,
  Layers,
  Loader2,
  Maximize2,
  Minus,
  PanelLeft,
  Presentation,
  Printer,
  Save,
  X,
} from 'lucide-react';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { getKindBadge } from '../utils/fileType';

export const TopBar: React.FC = () => {
  const {
    documents,
    activeDocId,
    settings,
    setActiveDoc,
    closeDocument,
    toggleSidebar,
    openFileViaDialog,
    createNewMarkdown,
    createNewHwp,
    createNewPpt,
    mergePdfsViaDialog,
    saveDocument,
    printActiveDocument,
    exportActiveAsPdf,
    toggleAutosave,
  } = useAppStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const lang = settings.language;
  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  const renderSaveBadge = () => {
    if (!activeDoc) return null;
    if (activeDoc.saveStatus === 'saving') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#00f3ff]/40 bg-[#00f3ff]/10 px-2 py-0.5 text-[11px] font-mono text-[#00f3ff]">
          <Loader2 className="h-3 w-3 animate-spin" />
          {translate(lang, 'topbar.statusSaving')}
        </span>
      );
    }
    if (activeDoc.saveStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#ff007f]/50 bg-[#ff007f]/15 px-2 py-0.5 text-[11px] font-mono text-[#ff007f]">
          <AlertCircle className="h-3 w-3" />
          {translate(lang, 'topbar.statusError')}
        </span>
      );
    }
    if (activeDoc.isDirty) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#ffb800]/50 bg-[#ffb800]/10 px-2 py-0.5 text-[11px] font-mono text-[#ffb800]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ffb800]" />
          {translate(lang, 'topbar.statusUnsaved')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#00ff9d]/40 bg-[#00ff9d]/10 px-2 py-0.5 text-[11px] font-mono text-[#00ff9d]">
        <CheckCircle2 className="h-3 w-3" />
        {translate(lang, 'topbar.statusSaved')}
      </span>
    );
  };

  return (
    <header className="no-print titlebar-drag fixed top-0 left-0 right-0 z-40 flex h-12 items-center gap-2 border-b border-[#00f3ff]/25 bg-[#05070e]/92 px-3 backdrop-blur-md">
      {/* Sidebar Toggle + Brand */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        <button
          onClick={toggleSidebar}
          title={translate(lang, 'topbar.toggleSidebar')}
          className={`grid h-8 w-8 place-items-center rounded-lg border transition ${
            settings.sidebarOpen
              ? 'border-[#00f3ff]/50 bg-[#00f3ff]/15 text-[#00f3ff]'
              : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 px-1.5 select-none">
          <svg
            viewBox="0 0 256 256"
            className="h-6 w-6 drop-shadow-[0_0_8px_rgba(0,243,255,0.6)]"
          >
            <rect
              x="16"
              y="16"
              width="224"
              height="224"
              rx="42"
              fill="#0c1322"
              stroke="#00f3ff"
              strokeWidth="12"
            />
            <path
              d="M76 56 H148 L184 92 V196 H76 Z"
              fill="none"
              stroke="#ff007f"
              strokeWidth="14"
              strokeLinejoin="round"
            />
            <line
              x1="98"
              y1="120"
              x2="158"
              y2="120"
              stroke="#00f3ff"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <line
              x1="98"
              y1="156"
              x2="142"
              y2="156"
              stroke="#00f3ff"
              strokeWidth="14"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-['Orbitron'] text-sm font-bold tracking-wider text-white neon-text-cyan">
            OMNI<span className="text-[#ff007f]">//</span>EDITER
          </span>
        </div>
      </div>

      {/* Document Tabs */}
      <div className="titlebar-no-drag flex flex-1 items-center gap-1 overflow-x-auto px-2">
        {documents.map((doc) => {
          const active = doc.id === activeDocId;
          const badge = getKindBadge(doc.kind);
          return (
            <div
              key={doc.id}
              onClick={() => setActiveDoc(doc.id)}
              className={`group flex h-8 max-w-[200px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs transition ${
                active
                  ? 'border-[#00f3ff]/60 bg-[#0c1322] text-white shadow-[0_0_12px_rgba(0,243,255,0.18)]'
                  : 'border-slate-800/80 bg-[#0a0f1d]/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span
                className={`rounded border px-1 py-0.2 font-mono text-[10px] font-semibold ${badge.colorClass}`}
              >
                {badge.label}
              </span>
              <span className="truncate font-medium">
                {doc.name}
                {doc.isDirty ? ' •' : ''}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  closeDocument(doc.id);
                }}
                className="ml-auto rounded p-0.5 text-slate-500 opacity-60 hover:bg-[#ff007f]/20 hover:text-[#ff007f] group-hover:opacity-100"
                title={translate(lang, 'common.close')}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Right Toolbar */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        {renderSaveBadge()}

        <button
          onClick={toggleAutosave}
          className={`hidden md:inline-flex h-7 items-center rounded-md border px-2 font-mono text-[11px] transition ${
            settings.autosaveEnabled
              ? 'border-[#00ff9d]/40 bg-[#00ff9d]/10 text-[#00ff9d]'
              : 'border-slate-700 bg-slate-900 text-slate-400'
          }`}
        >
          {settings.autosaveEnabled
            ? translate(lang, 'topbar.autosaveOn')
            : translate(lang, 'topbar.autosaveOff')}
        </button>

        {/* Single All-in-One Launcher Button */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#00f3ff]/50 bg-[#0c1322] px-3 font-['Orbitron'] text-[11px] font-bold tracking-wider text-[#00f3ff] transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/15"
          >
            <Layers className="h-3.5 w-3.5 text-[#ff007f]" />
            <span>ALL-IN-ONE</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-[#00f3ff]/40 bg-[#0a0f1d]/98 p-1.5 shadow-[0_0_25px_rgba(0,243,255,0.2)] backdrop-blur-md">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void openFileViaDialog();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-[#00f3ff]/15 hover:text-[#00f3ff]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#00f3ff]" />
                {translate(lang, 'topbar.openFile')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void mergePdfsViaDialog();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-white hover:bg-[#ff007f]/15 hover:text-[#ff007f]"
              >
                <Files className="h-3.5 w-3.5 text-[#ff007f]" />
                {translate(lang, 'topbar.mergePdf')}
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewMarkdown();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs text-slate-300 hover:bg-[#00f3ff]/10 hover:text-[#00f3ff]"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[#00f3ff]" />
                {translate(lang, 'topbar.newMd')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewHwp();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs text-slate-300 hover:bg-[#00ff9d]/10 hover:text-[#00ff9d]"
              >
                <FileText className="h-3.5 w-3.5 text-[#00ff9d]" />
                {translate(lang, 'topbar.newHwp')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewPpt();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs text-slate-300 hover:bg-[#ffb800]/10 hover:text-[#ffb800]"
              >
                <Presentation className="h-3.5 w-3.5 text-[#ffb800]" />
                {translate(lang, 'topbar.newPpt')}
              </button>
            </div>
          )}
        </div>

        {activeDoc && (
          <>
            <div className="mx-0.5 h-5 w-px bg-slate-800" />
            <button
              onClick={() => void saveDocument(activeDoc.id, false)}
              title={translate(lang, 'common.save')}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-800 bg-[#0a0f1d] text-slate-300 transition hover:border-[#00ff9d]/60 hover:text-[#00ff9d]"
            >
              <Save className="h-4 w-4" />
            </button>
            <button
              onClick={() => void saveDocument(activeDoc.id, true)}
              title={translate(lang, 'common.saveAs')}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-800 bg-[#0a0f1d] text-slate-300 transition hover:border-[#00f3ff]/60 hover:text-[#00f3ff]"
            >
              <FilePlus2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => void exportActiveAsPdf()}
              title={translate(lang, 'common.exportPdf')}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-800 bg-[#0a0f1d] text-slate-300 transition hover:border-[#b537f2]/60 hover:text-[#b537f2]"
            >
              <FileDown className="h-4 w-4" />
            </button>
            <button
              onClick={() => void printActiveDocument()}
              title={translate(lang, 'common.print')}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-800 bg-[#0a0f1d] text-slate-300 transition hover:border-[#00f3ff]/60 hover:text-[#00f3ff]"
            >
              <Printer className="h-4 w-4" />
            </button>
          </>
        )}

        {/* Electron Window Controls */}
        {window.omniAPI && (
          <div className="ml-1 flex items-center gap-1 border-l border-slate-800 pl-2">
            <button
              onClick={() => window.omniAPI?.windowMinimize()}
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => window.omniAPI?.windowMaximize()}
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => window.omniAPI?.windowClose()}
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-[#ff007f]/25 hover:text-[#ff007f]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
