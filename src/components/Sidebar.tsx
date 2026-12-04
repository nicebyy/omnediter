import React from 'react';
import { Clock, ListTree, Trash2 } from 'lucide-react';
import { extractToc } from '../core/markdown';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { getKindBadge } from '../utils/fileType';

interface SidebarProps {
  onSelectOutlineLine?: (id: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onSelectOutlineLine }) => {
  const {
    documents,
    activeDocId,
    settings,
    recentFiles,
    openRecentFile,
    deleteRecentEntry,
    setSidebarWidth,
  } = useAppStore();

  if (!settings.sidebarOpen) return null;

  const lang = settings.language;
  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = settings.sidebarWidth;
    const onMove = (mv: MouseEvent) => {
      setSidebarWidth(startWidth + (mv.clientX - startX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderOutline = () => {
    if (!activeDoc) {
      return (
        <p className="px-4 text-xs text-slate-500">
          {translate(lang, 'sidebar.noOutline')}
        </p>
      );
    }

    if (activeDoc.kind === 'markdown') {
      const toc = extractToc(activeDoc.markdownText ?? '');
      if (toc.length === 0) {
        return (
          <p className="px-4 text-xs text-slate-500">
            {translate(lang, 'sidebar.noOutline')}
          </p>
        );
      }
      return (
        <div className="space-y-0.5">
          {toc.map((item) => (
            <button
              key={`${item.id}-${item.line}`}
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('omni:md-jump-line', { detail: { line: item.line } })
                );
                if (onSelectOutlineLine) {
                  onSelectOutlineLine(item.id);
                } else {
                  const el = document.getElementById(item.id);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              style={{ paddingLeft: `${12 + (item.level - 1) * 12}px` }}
              className="block w-full truncate border-l-2 border-transparent py-1 pr-3 text-left text-xs text-slate-300 transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/10 hover:text-[#00f3ff]"
            >
              {item.text}
            </button>
          ))}
        </div>
      );
    }

    if (activeDoc.kind === 'pdf') {
      const activeCount = (activeDoc.pdfPages ?? []).filter((p) => !p.deleted).length;
      return (
        <div className="px-4 font-mono text-xs text-[#ff007f]">
          {translate(lang, 'sidebar.pagesCount', { count: activeCount })}
        </div>
      );
    }

    if (activeDoc.kind === 'hwp') {
      const blocks = activeDoc.hwpData?.blocks ?? [];
      return (
        <div className="space-y-1 px-4">
          {blocks
            .filter((b) => b.type === 'heading' || b.text.trim().length > 0)
            .slice(0, 18)
            .map((b) => (
              <div key={b.id} className="truncate text-xs text-slate-400">
                • {b.text}
              </div>
            ))}
        </div>
      );
    }

    if (activeDoc.kind === 'pptx') {
      const slides = activeDoc.pptData?.slides ?? [];
      return (
        <div className="px-4 font-mono text-xs text-[#ffb800]">
          {translate(lang, 'sidebar.slidesCount', { count: slides.length })}
        </div>
      );
    }

    return null;
  };

  return (
    <aside
      style={{ width: settings.sidebarWidth }}
      className="no-print fixed top-12 bottom-7 left-0 z-30 flex flex-col border-r border-[#00f3ff]/20 bg-[#0a0f1d]/95 backdrop-blur-md"
    >
      <div className="flex-1 overflow-y-auto py-4">
        <div className="mb-2 flex items-center gap-2 px-4 font-mono text-[11px] font-bold tracking-widest text-[#00f3ff] uppercase">
          <ListTree className="h-3.5 w-3.5" />
          {translate(lang, 'sidebar.outline')}
        </div>
        {renderOutline()}

        <div className="mt-6 border-t border-slate-800/80 pt-4">
          <div className="mb-2 flex items-center gap-2 px-4 font-mono text-[11px] font-bold tracking-widest text-slate-400 uppercase">
            <Clock className="h-3.5 w-3.5 text-[#ff007f]" />
            {translate(lang, 'sidebar.recentFiles')}
          </div>

          {recentFiles.length === 0 ? (
            <p className="px-4 text-xs text-slate-500">
              {translate(lang, 'sidebar.noRecent')}
            </p>
          ) : (
            <div className="space-y-1 px-2">
              {recentFiles.map((item) => {
                const badge = getKindBadge(item.kind);
                return (
                  <div
                    key={item.path}
                    className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#0c1322]"
                  >
                    <button
                      onClick={() => void openRecentFile(item.path)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[9px] ${badge.colorClass}`}
                      >
                        {badge.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-slate-200 group-hover:text-[#00f3ff]">
                          {item.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-500">
                          {item.path}
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => deleteRecentEntry(item.path)}
                      className="rounded p-1 text-slate-600 opacity-0 transition hover:bg-[#ff007f]/20 hover:text-[#ff007f] group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right-edge width resizer */}
      <div
        onMouseDown={startResize}
        role="separator"
        aria-orientation="vertical"
        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize transition hover:bg-[#00f3ff]/40"
      />
    </aside>
  );
};
