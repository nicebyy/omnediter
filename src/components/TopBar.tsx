import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileDown,
  FilePlus2,
  Loader2,
  Maximize2,
  Menu,
  Minus,
  PanelLeft,
  Plus,
  Printer,
  Save,
  Settings,
  X,
} from 'lucide-react';
import { AllInOneMenu } from './AllInOneMenu';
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
    saveDocument,
    printActiveDocument,
    exportActiveAsPdf,
    toggleAutosave,
    setSettingsOpen,
  } = useAppStore();

  const [leftMenuOpen, setLeftMenuOpen] = useState(false);
  const leftMenuRef = useRef<HTMLDivElement | null>(null);
  const lang = settings.language;
  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  useEffect(() => {
    if (!leftMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (leftMenuRef.current && !leftMenuRef.current.contains(e.target as Node)) {
        setLeftMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [leftMenuOpen]);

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

  const handleToggleFullscreen = () => {
    if (window.omniAPI) {
      window.omniAPI.windowMaximize();
    } else if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <header
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) handleToggleFullscreen();
      }}
      className="no-print titlebar-drag fixed top-0 left-0 right-0 z-40 flex h-12 select-none items-center gap-2 border-b border-[#00f3ff]/25 bg-[#05070e]/92 px-3 backdrop-blur-md"
    >
      {/* Top-Left Utility Menu + Sidebar Toggle + Brand */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        <div ref={leftMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setLeftMenuOpen((v) => !v)}
            title="Menu"
            className={`grid h-8 w-8 place-items-center rounded-lg border transition ${
              leftMenuOpen
                ? 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff007f]'
                : 'border-slate-800 bg-[#0a0f1d] text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]'
            }`}
          >
            <Menu className="h-4 w-4" />
          </button>

          {leftMenuOpen && (
            <div className="absolute left-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-[#00f3ff]/40 bg-[#0a0f1d]/98 p-1.5 shadow-[0_0_28px_rgba(0,243,255,0.2)] backdrop-blur-md">
              <button
                type="button"
                disabled={!activeDoc}
                onClick={() => {
                  setLeftMenuOpen(false);
                  if (activeDoc) void saveDocument(activeDoc.id, false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#00ff9d]/15 hover:text-[#00ff9d] disabled:opacity-35"
              >
                <Save className="h-3.5 w-3.5 text-[#00ff9d]" />
                {translate(lang, 'common.save')}
              </button>
              <button
                type="button"
                disabled={!activeDoc}
                onClick={() => {
                  setLeftMenuOpen(false);
                  if (activeDoc) void saveDocument(activeDoc.id, true);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#00f3ff]/15 hover:text-[#00f3ff] disabled:opacity-35"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-[#00f3ff]" />
                {translate(lang, 'common.saveAs')}
              </button>
              <button
                type="button"
                disabled={!activeDoc}
                onClick={() => {
                  setLeftMenuOpen(false);
                  void exportActiveAsPdf();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#b537f2]/15 hover:text-[#b537f2] disabled:opacity-35"
              >
                <FileDown className="h-3.5 w-3.5 text-[#b537f2]" />
                {translate(lang, 'common.exportPdf')}
              </button>
              <button
                type="button"
                disabled={!activeDoc}
                onClick={() => {
                  setLeftMenuOpen(false);
                  void printActiveDocument();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#00f3ff]/15 hover:text-[#00f3ff] disabled:opacity-35"
              >
                <Printer className="h-3.5 w-3.5 text-[#00f3ff]" />
                {translate(lang, 'common.print')}
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => toggleAutosave()}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-mono text-[11px] text-slate-300 hover:bg-slate-800/70"
              >
                <span>
                  {settings.autosaveEnabled
                    ? translate(lang, 'topbar.autosaveOn')
                    : translate(lang, 'topbar.autosaveOff')}
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    settings.autosaveEnabled ? 'bg-[#00ff9d]' : 'bg-slate-600'
                  }`}
                />
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setLeftMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#00f3ff]/15 hover:text-[#00f3ff]"
              >
                <Settings className="h-3.5 w-3.5 text-[#00f3ff]" />
                {translate(lang, 'settings.title')}
              </button>
            </div>
          )}
        </div>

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

        <div className="flex items-center gap-2 px-1 select-none">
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

      {/* Document Tabs + Add Tab (+) Button (empty space remains draggable / double-click to maximize) */}
      <div
        onDoubleClick={(e) => {
          if (e.target === e.currentTarget) handleToggleFullscreen();
        }}
        className="flex flex-1 items-center gap-1 overflow-x-auto px-2"
      >
        {documents.map((doc) => {
          const active = doc.id === activeDocId;
          const badge = getKindBadge(doc.kind);
          return (
            <div
              key={doc.id}
              onClick={() => setActiveDoc(doc.id)}
              className={`titlebar-no-drag group flex h-8 max-w-[200px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs transition ${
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
                  if (
                    !doc.isDirty ||
                    window.confirm(`"${doc.name}" 저장하지 않은 변경사항을 닫을까요?`)
                  ) {
                    closeDocument(doc.id);
                  }
                }}
                className="ml-auto rounded p-0.5 text-slate-500 opacity-60 hover:bg-[#ff007f]/20 hover:text-[#ff007f] group-hover:opacity-100"
                title={translate(lang, 'common.close')}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveDoc(null)}
          title="+"
          aria-label="New Tab"
          className="titlebar-no-drag grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-slate-800 bg-[#0a0f1d] text-slate-400 transition hover:border-[#00f3ff]/60 hover:bg-[#00f3ff]/10 hover:text-[#00f3ff]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right Status + All-in-One + Window Controls */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        {renderSaveBadge()}
        {activeDoc && <AllInOneMenu variant="compact" />}

        <div className="ml-1 flex items-center gap-1 border-l border-slate-800 pl-2">
          <button
            type="button"
            onClick={() => window.omniAPI?.windowMinimize()}
            aria-label="Minimize"
            className="grid h-7 w-7 place-items-center rounded text-slate-400 transition hover:bg-slate-800 hover:text-[#00f3ff]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label="Maximize"
            className="grid h-7 w-7 place-items-center rounded text-slate-400 transition hover:bg-slate-800 hover:text-[#00f3ff]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => (window.omniAPI ? window.omniAPI.windowClose() : window.close())}
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded text-slate-400 transition hover:bg-[#ff007f]/25 hover:text-[#ff007f]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
