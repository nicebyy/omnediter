import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';
import {
  findTextMatches,
  replaceAllText,
  replaceInHwpData,
  replaceInPdfAnnotations,
  replaceInPptData,
  replaceNthMatch,
} from '../core/findReplace';
import { useAppStore } from '../storage/appStore';

interface FindReplaceBarProps {
  open: boolean;
  showReplace: boolean;
  canReplace: boolean;
  onToggleReplace: (show: boolean) => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  open,
  showReplace,
  canReplace,
  onToggleReplace,
  onClose,
}) => {
  const {
    documents,
    activeDocId,
    updateMarkdownText,
    updateHwpData,
    updatePptData,
    updatePdfState,
    setFindQuery,
    setFindCaseSensitive,
    showToast,
  } = useAppStore();

  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchCursor, setMatchCursor] = useState(0);
  const [pdfPageTexts, setPdfPageTexts] = useState<string[]>([]);

  const findInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  useEffect(() => {
    setFindQuery(open ? query : '');
    setFindCaseSensitive(caseSensitive);
  }, [open, query, caseSensitive, setFindQuery, setFindCaseSensitive]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => {
      if (showReplace && query) {
        replaceInputRef.current?.focus();
      } else {
        findInputRef.current?.focus();
        findInputRef.current?.select();
      }
    }, 20);
  }, [open, showReplace, query]);

  // Extract searchable text from PDF pages when Find opens on a PDF
  useEffect(() => {
    if (!open || activeDoc?.kind !== 'pdf' || !activeDoc.pdfBytes) {
      setPdfPageTexts([]);
      return;
    }
    let cancelled = false;
    const task = pdfjsLib.getDocument({ data: new Uint8Array(activeDoc.pdfBytes) });
    task.promise
      .then(async (proxy) => {
        const texts: string[] = [];
        for (let i = 1; i <= proxy.numPages; i++) {
          const page = await proxy.getPage(i);
          const content = await page.getTextContent();
          const joined = content.items
            .map((it) => ('str' in it ? it.str : ''))
            .join(' ');
          texts.push(joined);
        }
        if (!cancelled) setPdfPageTexts(texts);
      })
      .catch(() => {
        if (!cancelled) setPdfPageTexts([]);
      });

    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [open, activeDoc?.id, activeDoc?.kind, activeDoc?.pdfBytes]);

  const searchableText = useMemo(() => {
    if (!activeDoc) return '';
    if (activeDoc.kind === 'markdown') return activeDoc.markdownText ?? '';
    if (activeDoc.kind === 'hwp' && activeDoc.hwpData) {
      return [
        activeDoc.hwpData.title,
        ...activeDoc.hwpData.blocks.map((b) =>
          b.rows ? b.rows.map((r) => r.join(' ')).join('\n') : b.text
        ),
      ].join('\n');
    }
    if (activeDoc.kind === 'pptx' && activeDoc.pptData) {
      return activeDoc.pptData.slides
        .map((s) => [...s.elements.map((e) => e.text), s.notes].join('\n'))
        .join('\n');
    }
    if (activeDoc.kind === 'pdf') {
      const annText = (activeDoc.pdfAnnotations ?? [])
        .map((a) => a.text)
        .join('\n');
      return [...pdfPageTexts, annText].join('\n');
    }
    return '';
  }, [activeDoc, pdfPageTexts]);

  const matches = useMemo(
    () => findTextMatches(searchableText, query, caseSensitive),
    [searchableText, query, caseSensitive]
  );

  useEffect(() => {
    setMatchCursor(0);
  }, [query, caseSensitive, activeDocId]);

  if (!open || !activeDoc) return null;

  const stepMatch = (delta: number) => {
    if (matches.length === 0) return;
    const next = (matchCursor + delta + matches.length) % matches.length;
    setMatchCursor(next);

    if (activeDoc.kind === 'pdf' && query) {
      const pages = activeDoc.pdfPages ?? [];
      const matchingPages = pages
        .map((p, idx) => ({ idx, text: pdfPageTexts[p.originalIndex] ?? '' }))
        .filter((p) => findTextMatches(p.text, query, caseSensitive).length > 0);
      if (matchingPages.length > 0) {
        const target = matchingPages[next % matchingPages.length];
        window.dispatchEvent(
          new CustomEvent('omni:pdf-jump-page', { detail: { pageIndex: target.idx } })
        );
      }
    }
  };

  const handleReplaceOne = () => {
    if (!query) return;
    if (activeDoc.kind === 'markdown') {
      const res = replaceNthMatch(
        activeDoc.markdownText ?? '',
        query,
        replacement,
        matchCursor,
        caseSensitive
      );
      if (res.replaced) updateMarkdownText(activeDoc.id, res.nextText);
    } else {
      handleReplaceAll();
    }
  };

  const handleReplaceAll = () => {
    if (!query) return;
    if (activeDoc.kind === 'markdown') {
      const res = replaceAllText(
        activeDoc.markdownText ?? '',
        query,
        replacement,
        caseSensitive
      );
      updateMarkdownText(activeDoc.id, res.nextText);
      showToast(`${res.count}개 대체 완료`);
    } else if (activeDoc.kind === 'hwp' && activeDoc.hwpData) {
      const res = replaceInHwpData(activeDoc.hwpData, query, replacement, caseSensitive);
      updateHwpData(activeDoc.id, res.nextData);
      showToast(`${res.count}개 대체 완료`);
    } else if (activeDoc.kind === 'pptx' && activeDoc.pptData) {
      const res = replaceInPptData(activeDoc.pptData, query, replacement, caseSensitive);
      updatePptData(activeDoc.id, res.nextData);
      showToast(`${res.count}개 대체 완료`);
    } else if (activeDoc.kind === 'pdf') {
      const res = replaceInPdfAnnotations(
        activeDoc.pdfAnnotations ?? [],
        query,
        replacement,
        caseSensitive
      );
      updatePdfState(activeDoc.id, activeDoc.pdfPages ?? [], res.nextAnnotations);
      showToast(`${res.count}개 주석 텍스트 대체 완료`);
    }
  };

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="no-print fixed top-28 right-6 z-50 w-80 rounded-xl border border-[#00f3ff]/50 bg-[#0a0f1d]/98 p-3 shadow-[0_0_28px_rgba(0,243,255,0.25)] backdrop-blur-md"
    >
      {/* Find Row */}
      <div className="flex items-center gap-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#00f3ff]" />
        <input
          ref={findInputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') stepMatch(e.shiftKey ? -1 : 1);
          }}
          placeholder="찾기 (Ctrl+F)"
          className="min-w-0 flex-1 rounded border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-white outline-none focus:border-[#00f3ff]"
        />
        <span className="shrink-0 font-mono text-[10px] text-slate-400">
          {matches.length > 0 ? `${matchCursor + 1}/${matches.length}` : '0/0'}
        </span>
        <button
          type="button"
          onClick={() => stepMatch(-1)}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => stepMatch(1)}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setCaseSensitive((v) => !v)}
          title="Aa"
          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
            caseSensitive
              ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
              : 'border-slate-800 text-slate-500'
          }`}
        >
          Aa
        </button>
        {canReplace && (
          <button
            type="button"
            onClick={() => onToggleReplace(!showReplace)}
            title="Ctrl+R"
            className={`rounded p-1 ${
              showReplace ? 'text-[#ff007f]' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Replace className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:text-[#ff007f]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Replace Row */}
      {canReplace && showReplace && (
        <div className="mt-2 flex items-center gap-1.5">
          <Replace className="h-3.5 w-3.5 shrink-0 text-[#ff007f]" />
          <input
            ref={replaceInputRef}
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleReplaceOne();
            }}
            placeholder="대체할 텍스트 (Ctrl+R)"
            className="min-w-0 flex-1 rounded border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-white outline-none focus:border-[#ff007f]"
          />
          <button
            type="button"
            onClick={handleReplaceOne}
            className="rounded border border-[#00f3ff]/40 bg-[#00f3ff]/10 px-2 py-1 text-[11px] text-[#00f3ff] hover:bg-[#00f3ff]/20"
          >
            대체
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="rounded border border-[#ff007f]/40 bg-[#ff007f]/15 px-2 py-1 text-[11px] text-[#ff007f] hover:bg-[#ff007f]/25"
          >
            모두
          </button>
        </div>
      )}
    </div>
  );
};
