import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Command,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Layers,
  Palette,
  PanelLeft,
  Presentation,
  Printer,
  Redo2,
  Replace,
  RotateCcw,
  Save,
  Search,
  Settings,
  Terminal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';

interface PaletteCommand {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    settings,
    activeDocId,
    zoom,
    setZoom,
    openFileViaDialog,
    createNewMarkdown,
    createNewHwp,
    createNewPpt,
    mergePdfsViaDialog,
    saveDocument,
    printActiveDocument,
    exportActiveAsPdf,
    undoActiveDocument,
    redoActiveDocument,
    toggleSidebar,
    toggleAutosave,
    setTheme,
    setSettingsOpen,
  } = useAppStore();

  const lang = settings.language;
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 15);
    }
  }, [commandPaletteOpen]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const list: PaletteCommand[] = [
      {
        id: 'open',
        label: translate(lang, 'topbar.openFile'),
        shortcut: 'Ctrl+O',
        icon: <FolderOpen className="h-3.5 w-3.5 text-[#00f3ff]" />,
        run: () => void openFileViaDialog(),
      },
      {
        id: 'new-md',
        label: translate(lang, 'topbar.newMd'),
        icon: <FileCode2 className="h-3.5 w-3.5 text-[#00f3ff]" />,
        run: () => createNewMarkdown(),
      },
      {
        id: 'new-hwp',
        label: translate(lang, 'topbar.newHwp'),
        icon: <FilePlus2 className="h-3.5 w-3.5 text-[#ff007f]" />,
        run: () => createNewHwp(),
      },
      {
        id: 'new-ppt',
        label: translate(lang, 'topbar.newPpt'),
        icon: <Presentation className="h-3.5 w-3.5 text-[#ffb800]" />,
        run: () => createNewPpt(),
      },
      {
        id: 'merge-pdf',
        label: translate(lang, 'topbar.mergePdf'),
        icon: <Layers className="h-3.5 w-3.5 text-[#00ff9d]" />,
        run: () => void mergePdfsViaDialog(),
      },
      {
        id: 'save',
        label: translate(lang, 'common.save'),
        shortcut: 'Ctrl+S',
        icon: <Save className="h-3.5 w-3.5 text-[#00ff9d]" />,
        run: () => {
          if (activeDocId) void saveDocument(activeDocId, false);
        },
      },
      {
        id: 'save-as',
        label: translate(lang, 'common.saveAs'),
        shortcut: 'Ctrl+Shift+S',
        icon: <Save className="h-3.5 w-3.5 text-slate-300" />,
        run: () => {
          if (activeDocId) void saveDocument(activeDocId, true);
        },
      },
      {
        id: 'export-pdf',
        label: translate(lang, 'common.exportPdf'),
        icon: <Printer className="h-3.5 w-3.5 text-[#ff007f]" />,
        run: () => void exportActiveAsPdf(),
      },
      {
        id: 'print',
        label: translate(lang, 'common.print'),
        shortcut: 'Ctrl+P',
        icon: <Printer className="h-3.5 w-3.5 text-slate-300" />,
        run: () => void printActiveDocument(),
      },
      {
        id: 'undo',
        label: translate(lang, 'menu.undo'),
        shortcut: 'Ctrl+Z',
        icon: <Undo2 className="h-3.5 w-3.5 text-slate-300" />,
        run: () => undoActiveDocument(),
      },
      {
        id: 'redo',
        label: translate(lang, 'menu.redo'),
        shortcut: 'Ctrl+Y',
        icon: <Redo2 className="h-3.5 w-3.5 text-slate-300" />,
        run: () => redoActiveDocument(),
      },
      {
        id: 'find',
        label: translate(lang, 'menu.find'),
        shortcut: 'Ctrl+F',
        icon: <Search className="h-3.5 w-3.5 text-[#00f3ff]" />,
        run: () => window.dispatchEvent(new CustomEvent('omni:open-find')),
      },
      {
        id: 'replace',
        label: translate(lang, 'menu.replace'),
        shortcut: 'Ctrl+R',
        icon: <Replace className="h-3.5 w-3.5 text-[#ff007f]" />,
        run: () => window.dispatchEvent(new CustomEvent('omni:open-replace')),
      },
      {
        id: 'toggle-sidebar',
        label: translate(lang, 'topbar.toggleSidebar'),
        shortcut: 'Ctrl+B',
        icon: <PanelLeft className="h-3.5 w-3.5 text-slate-300" />,
        run: () => toggleSidebar(),
      },
      {
        id: 'zoom-in',
        label: translate(lang, 'pdf.zoomIn'),
        icon: <ZoomIn className="h-3.5 w-3.5 text-slate-300" />,
        run: () => setZoom(zoom + 0.15),
      },
      {
        id: 'zoom-out',
        label: translate(lang, 'pdf.zoomOut'),
        icon: <ZoomOut className="h-3.5 w-3.5 text-slate-300" />,
        run: () => setZoom(zoom - 0.15),
      },
      {
        id: 'zoom-reset',
        label: `${translate(lang, 'common.reset')} (100%)`,
        shortcut: 'Ctrl+0',
        icon: <RotateCcw className="h-3.5 w-3.5 text-slate-300" />,
        run: () => setZoom(1),
      },
      {
        id: 'autosave',
        label: settings.autosaveEnabled
          ? translate(lang, 'topbar.autosaveOn')
          : translate(lang, 'topbar.autosaveOff'),
        icon: <Terminal className="h-3.5 w-3.5 text-[#00ff9d]" />,
        run: () => toggleAutosave(),
      },
      {
        id: 'theme-cyberpunk',
        label: `${translate(lang, 'settings.theme')}: ${translate(lang, 'settings.themeCyberpunk')}`,
        icon: <Palette className="h-3.5 w-3.5 text-[#00f3ff]" />,
        run: () => setTheme('cyberpunk'),
      },
      {
        id: 'theme-white',
        label: `${translate(lang, 'settings.theme')}: ${translate(lang, 'settings.themeWhite')}`,
        icon: <Palette className="h-3.5 w-3.5 text-slate-300" />,
        run: () => setTheme('white'),
      },
      {
        id: 'theme-dark',
        label: `${translate(lang, 'settings.theme')}: ${translate(lang, 'settings.themeDark')}`,
        icon: <Palette className="h-3.5 w-3.5 text-slate-300" />,
        run: () => setTheme('dark'),
      },
      {
        id: 'theme-chalkboard',
        label: `${translate(lang, 'settings.theme')}: ${translate(lang, 'settings.themeChalkboard')}`,
        icon: <Palette className="h-3.5 w-3.5 text-[#00ff9d]" />,
        run: () => setTheme('chalkboard'),
      },
      {
        id: 'settings',
        label: translate(lang, 'settings.title'),
        shortcut: 'Ctrl+,',
        icon: <Settings className="h-3.5 w-3.5 text-[#00f3ff]" />,
        run: () => setSettingsOpen(true),
      },
    ];
    return list;
  }, [
    lang,
    activeDocId,
    zoom,
    settings.autosaveEnabled,
    openFileViaDialog,
    createNewMarkdown,
    createNewHwp,
    createNewPpt,
    mergePdfsViaDialog,
    saveDocument,
    exportActiveAsPdf,
    printActiveDocument,
    undoActiveDocument,
    redoActiveDocument,
    toggleSidebar,
    setZoom,
    toggleAutosave,
    setTheme,
    setSettingsOpen,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.shortcut?.toLowerCase().includes(q) ?? false) ||
        c.id.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!commandPaletteOpen) return null;

  const execute = (cmd?: PaletteCommand) => {
    if (!cmd) return;
    setCommandPaletteOpen(false);
    cmd.run();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-20 backdrop-blur-sm"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setCommandPaletteOpen(false);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((i) =>
              filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[selectedIndex]);
          }
        }}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#00f3ff]/40 bg-[#0a0f1d] shadow-[0_0_40px_rgba(0,243,255,0.25)]"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3">
          <Command className="h-4 w-4 shrink-0 text-[#00f3ff]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={translate(lang, 'menu.commandPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />
          <span className="rounded border border-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500">
              {translate(lang, 'menu.noCommands')}
            </p>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => execute(cmd)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  idx === selectedIndex
                    ? 'bg-[#00f3ff]/15 text-[#00f3ff]'
                    : 'text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {cmd.icon}
                  <span>{cmd.label}</span>
                </span>
                {cmd.shortcut && (
                  <kbd className="rounded border border-slate-700/70 bg-slate-900/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    {cmd.shortcut}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
