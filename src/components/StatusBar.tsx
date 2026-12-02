import React from 'react';
import { Globe } from 'lucide-react';
import { useAppStore } from '../storage/appStore';

export const StatusBar: React.FC = () => {
  const { documents, activeDocId, settings, setLanguage } = useAppStore();
  const lang = settings.language;
  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  return (
    <footer className="no-print fixed right-0 bottom-0 left-0 z-40 flex h-7 items-center justify-between border-t border-[#00f3ff]/20 bg-[#05070e]/95 px-3 font-mono text-[11px] text-slate-400">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-[#00ff9d]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00ff9d] shadow-[0_0_6px_#00ff9d]" />
          AUTO
        </span>
        {activeDoc?.path && (
          <span className="hidden max-w-md truncate text-slate-500 md:inline">
            {activeDoc.path}
          </span>
        )}
      </div>

      <button
        onClick={() => setLanguage(lang === 'ko' ? 'en' : 'ko')}
        className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#0a0f1d] px-2 py-0.5 text-[10px] text-[#00f3ff] hover:border-[#00f3ff]/50"
      >
        <Globe className="h-3 w-3" />
        {lang.toUpperCase()}
      </button>
    </footer>
  );
};
