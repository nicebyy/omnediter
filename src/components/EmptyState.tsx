import React, { useState } from 'react';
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

export const EmptyState: React.FC = () => {
  const {
    settings,
    openFileViaDialog,
    createNewMarkdown,
    mergePdfsViaDialog,
    createNewHwp,
    createNewPpt,
  } = useAppStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const lang = settings.language;

  return (
    <div className="cyber-grid-bg flex h-full w-full items-center justify-center p-6">
      <div className="relative flex flex-col items-center text-center">
        <h1 className="font-['Orbitron'] text-4xl font-extrabold tracking-widest text-white neon-text-cyan sm:text-5xl">
          {translate(lang, 'empty.title')}
        </h1>
        <p className="mt-2 font-mono text-xs tracking-wider text-slate-400">
          .MD · .PDF · .HWP / .HWPX · .PPTX
        </p>

        {/* Single All-in-One Button */}
        <div className="relative mt-8">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex items-center gap-3 rounded-xl border border-[#00f3ff]/70 bg-[#0a0f1d] px-7 py-4 font-['Orbitron'] text-sm font-bold tracking-wider text-[#00f3ff] shadow-[0_0_25px_rgba(0,243,255,0.22)] transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/15 hover:shadow-[0_0_35px_rgba(0,243,255,0.38)]"
          >
            <Layers className="h-5 w-5 text-[#ff007f]" />
            <span>ALL-IN-ONE</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {menuOpen && (
            <div className="absolute left-1/2 z-30 mt-3 w-64 -translate-x-1/2 overflow-hidden rounded-xl border border-[#00f3ff]/40 bg-[#0a0f1d]/98 p-1.5 shadow-[0_0_30px_rgba(0,243,255,0.2)] backdrop-blur-md">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void openFileViaDialog();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-white transition hover:bg-[#00f3ff]/15 hover:text-[#00f3ff]"
              >
                <FolderOpen className="h-4 w-4 text-[#00f3ff]" />
                {translate(lang, 'empty.openAny')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void mergePdfsViaDialog();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-white transition hover:bg-[#ff007f]/15 hover:text-[#ff007f]"
              >
                <Files className="h-4 w-4 text-[#ff007f]" />
                {translate(lang, 'empty.mergePdf')}
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewMarkdown();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-slate-300 transition hover:bg-[#00f3ff]/10 hover:text-[#00f3ff]"
              >
                <FileCode2 className="h-4 w-4 text-[#00f3ff]" />
                {translate(lang, 'empty.createMd')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewHwp();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-slate-300 transition hover:bg-[#00ff9d]/10 hover:text-[#00ff9d]"
              >
                <FileText className="h-4 w-4 text-[#00ff9d]" />
                {translate(lang, 'empty.createHwp')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  createNewPpt();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-slate-300 transition hover:bg-[#ffb800]/10 hover:text-[#ffb800]"
              >
                <Presentation className="h-4 w-4 text-[#ffb800]" />
                {translate(lang, 'empty.createPpt')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
