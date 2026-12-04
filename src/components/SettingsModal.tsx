import React from 'react';
import { Check, Palette, Settings2, X } from 'lucide-react';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import type { ThemeMode } from '../types/document';

const THEME_CARDS: Array<{
  id: ThemeMode;
  labelKey:
    | 'settings.themeCyberpunk'
    | 'settings.themeWhite'
    | 'settings.themeDark'
    | 'settings.themeChalkboard';
  bg: string;
  accent: string;
  text: string;
}> = [
  {
    id: 'cyberpunk',
    labelKey: 'settings.themeCyberpunk',
    bg: '#05070e',
    accent: '#00f3ff',
    text: '#f1f5f9',
  },
  {
    id: 'white',
    labelKey: 'settings.themeWhite',
    bg: '#f8fafc',
    accent: '#2563eb',
    text: '#0f172a',
  },
  {
    id: 'dark',
    labelKey: 'settings.themeDark',
    bg: '#121215',
    accent: '#60a5fa',
    text: '#e4e4e7',
  },
  {
    id: 'chalkboard',
    labelKey: 'settings.themeChalkboard',
    bg: '#14281d',
    accent: '#f4d35e',
    text: '#f4f1de',
  },
];

export const SettingsModal: React.FC = () => {
  const {
    settings,
    settingsOpen,
    setSettingsOpen,
    setTheme,
    setLanguage,
    setFontSize,
    toggleAutosave,
    toggleScanlines,
    toggleCat,
  } = useAppStore();

  if (!settingsOpen) return null;

  const lang = settings.language;

  return (
    <div
      onClick={() => setSettingsOpen(false)}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#00f3ff]/35 bg-[#0a0f1d] p-5 shadow-[0_0_40px_rgba(0,0,0,0.65)]"
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Settings2 className="h-4 w-4 text-[#00f3ff]" />
            {translate(lang, 'settings.title')}
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Theme Picker */}
        <div className="mb-5">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Palette className="h-3.5 w-3.5 text-[#ff007f]" />
            {translate(lang, 'settings.theme')}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_CARDS.map((card) => {
              const active = settings.theme === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setTheme(card.id)}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-[#00f3ff] ring-1 ring-[#00f3ff]/60'
                      : 'border-slate-700/80 hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: card.bg, color: card.text }}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: card.accent }}
                    />
                    <span className="text-xs font-semibold">
                      {translate(lang, card.labelKey)}
                    </span>
                  </div>
                  {active && <Check className="h-3.5 w-3.5" style={{ color: card.accent }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language & Toggles */}
        <div className="space-y-2.5 border-t border-slate-800 pt-4 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2">
            <span className="text-slate-300">{translate(lang, 'settings.language')}</span>
            <div className="flex gap-1">
              {(['ko', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                    lang === code
                      ? 'bg-[#00f3ff]/20 text-[#00f3ff] border border-[#00f3ff]/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleAutosave}
            className="flex w-full items-center justify-between rounded-lg bg-black/20 px-3 py-2.5 text-left"
          >
            <span className="text-slate-300">{translate(lang, 'settings.autosave')}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                settings.autosaveEnabled
                  ? 'bg-[#00ff9d]/20 text-[#00ff9d]'
                  : 'bg-slate-700 text-slate-400'
              }`}
            >
              {settings.autosaveEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Editor Font Size */}
          <div className="rounded-lg bg-black/20 px-3 py-2.5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-300">{translate(lang, 'settings.fontSize')}</span>
              <span className="font-mono text-[11px] font-bold text-[#00f3ff]">
                {settings.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={22}
              step={1}
              value={settings.fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-[#00f3ff]"
            />
          </div>

          <button
            type="button"
            onClick={toggleCat}
            className="flex w-full items-center justify-between rounded-lg bg-black/20 px-3 py-2.5 text-left"
          >
            <span className="text-slate-300">{translate(lang, 'settings.cyberCat')}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                settings.catEnabled
                  ? 'bg-[#00ff9d]/20 text-[#00ff9d]'
                  : 'bg-slate-700 text-slate-400'
              }`}
            >
              {settings.catEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          {settings.theme === 'cyberpunk' && (
            <button
              type="button"
              onClick={toggleScanlines}
              className="flex w-full items-center justify-between rounded-lg bg-black/20 px-3 py-2.5 text-left"
            >
              <span className="text-slate-300">{translate(lang, 'settings.scanlines')}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                  settings.scanlinesEnabled
                    ? 'bg-[#00f3ff]/20 text-[#00f3ff]'
                    : 'bg-slate-700 text-slate-400'
                }`}
              >
                {settings.scanlinesEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
