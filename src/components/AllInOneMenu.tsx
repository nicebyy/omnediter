import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  FileCode2,
  FileText,
  Files,
  FolderOpen,
  Layers,
  Presentation,
} from 'lucide-react';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';

interface AllInOneMenuProps {
  variant?: 'hero' | 'compact';
}

export const AllInOneMenu: React.FC<AllInOneMenuProps> = ({ variant = 'compact' }) => {
  const {
    settings,
    openFileViaDialog,
    mergePdfsViaDialog,
    createNewMarkdown,
    createNewHwp,
    createNewPpt,
  } = useAppStore();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lang = settings.language;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const actions = [
    {
      label: translate(lang, variant === 'hero' ? 'empty.openAny' : 'topbar.openFile'),
      icon: FolderOpen,
      color: 'text-[#00f3ff]',
      hover: 'hover:bg-[#00f3ff]/15 hover:text-[#00f3ff]',
      onClick: () => void openFileViaDialog(),
      dividerAfter: false,
    },
    {
      label: translate(lang, variant === 'hero' ? 'empty.mergePdf' : 'topbar.mergePdf'),
      icon: Files,
      color: 'text-[#ff007f]',
      hover: 'hover:bg-[#ff007f]/15 hover:text-[#ff007f]',
      onClick: () => void mergePdfsViaDialog(),
      dividerAfter: true,
    },
    {
      label: translate(lang, variant === 'hero' ? 'empty.createMd' : 'topbar.newMd'),
      icon: FileCode2,
      color: 'text-[#00f3ff]',
      hover: 'hover:bg-[#00f3ff]/10 hover:text-[#00f3ff]',
      onClick: createNewMarkdown,
      dividerAfter: false,
    },
    {
      label: translate(lang, variant === 'hero' ? 'empty.createHwp' : 'topbar.newHwp'),
      icon: FileText,
      color: 'text-[#00ff9d]',
      hover: 'hover:bg-[#00ff9d]/10 hover:text-[#00ff9d]',
      onClick: createNewHwp,
      dividerAfter: false,
    },
    {
      label: translate(lang, variant === 'hero' ? 'empty.createPpt' : 'topbar.newPpt'),
      icon: Presentation,
      color: 'text-[#ffb800]',
      hover: 'hover:bg-[#ffb800]/10 hover:text-[#ffb800]',
      onClick: createNewPpt,
      dividerAfter: false,
    },
  ];

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={
          isHero
            ? "inline-flex items-center gap-3 rounded-xl border border-[#00f3ff]/70 bg-[#0a0f1d] px-7 py-4 font-['Orbitron'] text-sm font-bold tracking-wider text-[#00f3ff] shadow-[0_0_25px_rgba(0,243,255,0.22)] transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/15"
            : "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#00f3ff]/50 bg-[#0c1322] px-3 font-['Orbitron'] text-[11px] font-bold tracking-wider text-[#00f3ff] transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/15"
        }
      >
        <Layers className={isHero ? 'h-5 w-5 text-[#ff007f]' : 'h-3.5 w-3.5 text-[#ff007f]'} />
        <span>ALL-IN-ONE</span>
        <ChevronDown
          className={`${isHero ? 'h-4 w-4' : 'h-3 w-3'} transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 mt-2 overflow-hidden rounded-xl border border-[#00f3ff]/40 bg-[#0a0f1d]/98 p-1.5 shadow-[0_0_28px_rgba(0,243,255,0.2)] backdrop-blur-md ${
            isHero ? 'left-1/2 w-64 -translate-x-1/2' : 'right-0 w-52'
          }`}
        >
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <React.Fragment key={item.label}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-200 transition ${item.hover}`}
                >
                  <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                  <span>{item.label}</span>
                </button>
                {item.dividerAfter && <div className="my-1 h-px bg-slate-800" />}
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
