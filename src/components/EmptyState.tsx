import React from 'react';
import { FileCode2, FileText, Files, FolderOpen, Presentation } from 'lucide-react';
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

  const lang = settings.language;

  return (
    <div className="cyber-grid-bg flex h-full w-full items-center justify-center overflow-y-auto p-6">
      <div className="w-full max-w-3xl rounded-2xl border border-[#00f3ff]/30 bg-[#0a0f1d]/90 p-8 shadow-[0_0_40px_rgba(0,243,255,0.12)] backdrop-blur-md">
        <div className="mb-6 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#ff007f]/40 bg-[#ff007f]/10 px-3 py-1 font-mono text-xs text-[#ff007f]">
            NETRUNNER DOCUMENT STUDIO v1.0
          </div>
          <h1 className="font-['Orbitron'] text-3xl font-extrabold tracking-wider text-white neon-text-cyan sm:text-4xl">
            {translate(lang, 'empty.title')}
          </h1>
          <p className="mt-2 text-sm font-medium text-[#00f3ff]">
            {translate(lang, 'empty.subtitle')}
          </p>
          <p className="mx-auto mt-3 max-w-xl text-xs leading-relaxed text-slate-400">
            {translate(lang, 'empty.desc')}
          </p>
        </div>

        {/* Action Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            onClick={openFileViaDialog}
            className="flex flex-col items-start gap-2 rounded-xl border border-[#00f3ff]/40 bg-[#0c1322] p-4 text-left transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/10 hover:shadow-[0_0_20px_rgba(0,243,255,0.2)]"
          >
            <FolderOpen className="h-5 w-5 text-[#00f3ff]" />
            <span className="text-sm font-bold text-white">
              {translate(lang, 'empty.openAny')}
            </span>
            <span className="text-[11px] text-slate-400">
              .md .pdf .hwp .hwpx .pptx
            </span>
          </button>

          <button
            onClick={createNewMarkdown}
            className="flex flex-col items-start gap-2 rounded-xl border border-[#00f3ff]/25 bg-[#0c1322] p-4 text-left transition hover:border-[#00f3ff] hover:bg-[#00f3ff]/10"
          >
            <FileCode2 className="h-5 w-5 text-[#00f3ff]" />
            <span className="text-sm font-bold text-white">
              {translate(lang, 'empty.createMd')}
            </span>
            <span className="text-[11px] text-slate-400">
              CodeMirror + Live Split View
            </span>
          </button>

          <button
            onClick={mergePdfsViaDialog}
            className="flex flex-col items-start gap-2 rounded-xl border border-[#ff007f]/35 bg-[#0c1322] p-4 text-left transition hover:border-[#ff007f] hover:bg-[#ff007f]/10 hover:shadow-[0_0_20px_rgba(255,0,127,0.2)]"
          >
            <Files className="h-5 w-5 text-[#ff007f]" />
            <span className="text-sm font-bold text-white">
              {translate(lang, 'empty.mergePdf')}
            </span>
            <span className="text-[11px] text-slate-400">
              Combine · Rotate · Split · Print
            </span>
          </button>

          <button
            onClick={createNewHwp}
            className="flex flex-col items-start gap-2 rounded-xl border border-[#00ff9d]/30 bg-[#0c1322] p-4 text-left transition hover:border-[#00ff9d] hover:bg-[#00ff9d]/10"
          >
            <FileText className="h-5 w-5 text-[#00ff9d]" />
            <span className="text-sm font-bold text-white">
              {translate(lang, 'empty.createHwp')}
            </span>
            <span className="text-[11px] text-slate-400">
              HWP / HWPX Structured Editor
            </span>
          </button>

          <button
            onClick={createNewPpt}
            className="flex flex-col items-start gap-2 rounded-xl border border-[#ffb800]/30 bg-[#0c1322] p-4 text-left transition hover:border-[#ffb800] hover:bg-[#ffb800]/10 sm:col-span-2 lg:col-span-2"
          >
            <Presentation className="h-5 w-5 text-[#ffb800]" />
            <span className="text-sm font-bold text-white">
              {translate(lang, 'empty.createPpt')}
            </span>
            <span className="text-[11px] text-slate-400">
              Slide Sorter · Canvas Editor · Export .pptx
            </span>
          </button>
        </div>

        <div className="mt-6 rounded-xl border border-dashed border-slate-700/80 bg-[#05070e]/70 py-3 text-center font-mono text-xs text-slate-400">
          {translate(lang, 'common.dropHint')}
        </div>
      </div>
    </div>
  );
};
