import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown as markdownLang } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  ArrowLeftRight,
  Bold,
  Code2,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  PenLine,
  Quote,
  Table,
} from 'lucide-react';
import { computeMarkdownStats, renderMarkdownHtml } from '../core/markdown';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { pickImageAsDataUrl } from '../utils/filePicker';
import type { OpenDocument } from '../types/document';

interface MarkdownViewProps {
  doc: OpenDocument;
}

const cyberEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: '#070b14',
    color: '#e2e8f0',
    fontSize: '14.5px',
    fontFamily: "'Share Tech Mono', 'Pretendard Variable', monospace",
  },
  '.cm-content': {
    padding: '20px 18px',
    caretColor: '#00f3ff',
  },
  '.cm-cursor': {
    borderLeftColor: '#00f3ff',
    borderLeftWidth: '2px',
  },
  '.cm-gutters': {
    backgroundColor: '#05070e',
    color: '#475569',
    borderRight: '1px solid rgba(0, 243, 255, 0.15)',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(0, 243, 255, 0.06)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'rgba(0, 243, 255, 0.1)',
    color: '#00f3ff',
  },
});

export const MarkdownView: React.FC<MarkdownViewProps> = ({ doc }) => {
  const { markdownViewMode, setMarkdownViewMode, updateMarkdownText, settings } =
    useAppStore();
  const lang = settings.language;

  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const splitHostRef = useRef<HTMLDivElement | null>(null);
  const [syncScroll, setSyncScroll] = useState(true);
  const [splitRatio, setSplitRatio] = useState(50);
  const [swapped, setSwapped] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const syncScrollRef = useRef(syncScroll);
  syncScrollRef.current = syncScroll;
  const syncSourceRef = useRef<'editor' | 'preview' | null>(null);

  const text = doc.markdownText ?? '';
  const stats = useMemo(() => computeMarkdownStats(text), [text]);
  const renderedHtml = useMemo(() => renderMarkdownHtml(text), [text]);

  useEffect(() => {
    if (!editorHostRef.current || markdownViewMode === 'preview') return;

    const state = EditorState.create({
      doc: doc.markdownText ?? '',
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        markdownLang(),
        oneDark,
        cyberEditorTheme,
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            updateMarkdownText(doc.id, update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: editorHostRef.current,
    });
    viewRef.current = view;

    const scroller = view.scrollDOM;
    const handleEditorScroll = () => {
      if (!syncScrollRef.current || !previewRef.current) return;
      if (syncSourceRef.current === 'preview') return;
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      if (maxScroll <= 0) return;
      const ratio = scroller.scrollTop / maxScroll;
      const previewMax =
        previewRef.current.scrollHeight - previewRef.current.clientHeight;
      if (previewMax <= 0) return;
      syncSourceRef.current = 'editor';
      previewRef.current.scrollTop = ratio * previewMax;
      requestAnimationFrame(() => {
        if (syncSourceRef.current === 'editor') syncSourceRef.current = null;
      });
    };
    scroller.addEventListener('scroll', handleEditorScroll);

    return () => {
      scroller.removeEventListener('scroll', handleEditorScroll);
      view.destroy();
      viewRef.current = null;
    };
    // Re-create CodeMirror when switching active doc or toggling out of preview-only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, markdownViewMode === 'preview']);

  useEffect(() => {
    const previewEl = previewRef.current;
    if (!previewEl || markdownViewMode !== 'split') return;

    const handlePreviewScroll = () => {
      const editorScroller = viewRef.current?.scrollDOM;
      if (!syncScrollRef.current || !editorScroller) return;
      if (syncSourceRef.current === 'editor') return;
      const previewMax = previewEl.scrollHeight - previewEl.clientHeight;
      if (previewMax <= 0) return;
      const ratio = previewEl.scrollTop / previewMax;
      const editorMax = editorScroller.scrollHeight - editorScroller.clientHeight;
      if (editorMax <= 0) return;
      syncSourceRef.current = 'preview';
      editorScroller.scrollTop = ratio * editorMax;
      requestAnimationFrame(() => {
        if (syncSourceRef.current === 'preview') syncSourceRef.current = null;
      });
    };

    previewEl.addEventListener('scroll', handlePreviewScroll);
    return () => previewEl.removeEventListener('scroll', handlePreviewScroll);
  }, [doc.id, markdownViewMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    const next = doc.markdownText ?? '';
    if (current !== next) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: next },
      });
    }
  }, [doc.markdownText]);

  useEffect(() => {
    const onJump = (e: Event) => {
      const lineNum = (e as CustomEvent<{ line: number }>).detail?.line;
      const view = viewRef.current;
      if (!view || typeof lineNum !== 'number') return;
      const safeLine = Math.max(1, Math.min(view.state.doc.lines, lineNum));
      const lineInfo = view.state.doc.line(safeLine);
      view.dispatch({
        selection: { anchor: lineInfo.from },
        effects: EditorView.scrollIntoView(lineInfo.from, { y: 'start' }),
      });
    };
    window.addEventListener('omni:md-jump-line', onJump);
    return () => window.removeEventListener('omni:md-jump-line', onJump);
  }, []);

  const insertSnippet = (before: string, after = '') => {
    const view = viewRef.current;
    if (!view) return;
    const sel = view.state.selection.main;
    const selected = view.state.sliceDoc(sel.from, sel.to);
    const replacement = `${before}${selected}${after}`;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: replacement },
      selection: { anchor: sel.from + before.length, head: sel.from + before.length + selected.length },
    });
    view.focus();
  };

  return (
    <div className="flex h-full flex-col bg-[#05070e]">
      {/* Markdown Sub-Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#00f3ff]/20 bg-[#0a0f1d]/90 px-4 py-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMarkdownViewMode('split')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              markdownViewMode === 'split'
                ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
                : 'border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {translate(lang, 'markdown.modeSplit')}
          </button>
          <button
            onClick={() => setMarkdownViewMode('edit')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              markdownViewMode === 'edit'
                ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
                : 'border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            {translate(lang, 'markdown.modeEdit')}
          </button>
          <button
            onClick={() => setMarkdownViewMode('preview')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              markdownViewMode === 'preview'
                ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
                : 'border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {translate(lang, 'markdown.modePreview')}
          </button>

          {markdownViewMode !== 'preview' && (
            <>
              <div className="mx-1.5 h-4 w-px bg-slate-800" />
              <button
                onClick={() => insertSnippet('## ', '')}
                title="Heading"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('**', '**')}
                title="Bold"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('*', '*')}
                title="Italic"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('> ', '')}
                title="Quote"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#ff007f]"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('```ts\n', '\n```')}
                title="Code Block"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00ff9d]"
              >
                <Code2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() =>
                  insertSnippet('\n| Col 1 | Col 2 |\n| --- | --- |\n| Val 1 | Val 2 |\n')
                }
                title="Table"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#ffb800]"
              >
                <Table className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={async () => {
                  const img = await pickImageAsDataUrl();
                  if (img) insertSnippet(`\n![${img.name}](${img.dataUrl})\n`);
                }}
                title="Image"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00ff9d]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
          {markdownViewMode === 'split' && (
            <>
              <button
                type="button"
                onClick={() => setSwapped((v) => !v)}
                title="좌/우 위치 전환"
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition ${
                  swapped
                    ? 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff007f]'
                    : 'border-slate-700 bg-[#05070e] text-slate-300 hover:border-[#00f3ff]/60 hover:text-[#00f3ff]'
                }`}
              >
                <ArrowLeftRight className="h-3 w-3" />
                좌우 전환
              </button>
              <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={syncScroll}
                  onChange={(e) => setSyncScroll(e.target.checked)}
                  className="accent-[#00f3ff]"
                />
                {translate(lang, 'markdown.syncScroll')}
              </label>
            </>
          )}
          <span>{translate(lang, 'markdown.words', { count: stats.words })}</span>
          <span>{translate(lang, 'markdown.lines', { count: stats.lines })}</span>
          <span className="text-[#00f3ff]">
            {translate(lang, 'markdown.readTime', { min: stats.readTimeMinutes })}
          </span>
        </div>
      </div>

      {/* Split / Single Workspace */}
      <div
        ref={splitHostRef}
        className={`flex min-h-0 flex-1 ${
          markdownViewMode === 'split' && swapped ? 'flex-row-reverse' : 'flex-row'
        } ${isResizing ? 'select-none' : ''}`}
      >
        {markdownViewMode !== 'preview' && (
          <div
            style={
              markdownViewMode === 'split'
                ? { width: `${swapped ? 100 - splitRatio : splitRatio}%` }
                : undefined
            }
            className={`no-print h-full shrink-0 overflow-hidden ${
              markdownViewMode === 'split' ? '' : 'w-full'
            }`}
          >
            <div ref={editorHostRef} className="h-full w-full" />
          </div>
        )}

        {markdownViewMode === 'split' && (
          <div
            role="separator"
            aria-orientation="vertical"
            onDoubleClick={() => setSplitRatio(50)}
            onPointerDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
              const onMove = (ev: PointerEvent) => {
                if (!splitHostRef.current) return;
                const rect = splitHostRef.current.getBoundingClientRect();
                if (rect.width <= 0) return;
                const pct = ((ev.clientX - rect.left) / rect.width) * 100;
                setSplitRatio(Math.max(20, Math.min(80, pct)));
              };
              const onUp = () => {
                setIsResizing(false);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            className={`no-print group relative z-10 flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-[#0a0f1d] transition ${
              isResizing ? 'bg-[#00f3ff]/30' : 'hover:bg-[#00f3ff]/20'
            }`}
          >
            <div
              className={`h-10 w-0.5 rounded-full transition ${
                isResizing
                  ? 'bg-[#00f3ff] shadow-[0_0_8px_#00f3ff]'
                  : 'bg-[#00f3ff]/40 group-hover:bg-[#00f3ff]'
              }`}
            />
          </div>
        )}

        {markdownViewMode !== 'edit' && (
          <div
            ref={previewRef}
            className={`print-area h-full min-w-0 flex-1 overflow-y-auto bg-[#05070e] px-8 py-8`}
          >
            <article
              className="omni-prose mx-auto max-w-3xl pb-24"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
