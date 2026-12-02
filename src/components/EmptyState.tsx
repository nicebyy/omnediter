import React from 'react';
import { AllInOneMenu } from './AllInOneMenu';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';

export const EmptyState: React.FC = () => {
  const lang = useAppStore((s) => s.settings.language);

  return (
    <div className="cyber-grid-bg flex h-full w-full items-center justify-center p-6">
      <div className="flex flex-col items-center text-center">
        <h1 className="font-['Orbitron'] text-4xl font-extrabold tracking-widest text-white neon-text-cyan sm:text-5xl">
          {translate(lang, 'empty.title')}
        </h1>
        <p className="mt-2 font-mono text-xs tracking-wider text-slate-400">
          .MD · .PDF · .HWP / .HWPX · .PPTX
        </p>
        <div className="mt-8">
          <AllInOneMenu variant="hero" />
        </div>
      </div>
    </div>
  );
};
