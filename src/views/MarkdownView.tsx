import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compartment, EditorState, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { markdown as markdownLang } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  ArrowLeftRight,
  Bold,
  CheckSquare,
  Code2,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  Minus,
  PenLine,
  Quote,
  Strikethrough,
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

class DataImageWidget extends WidgetType {
  constructor(readonly sizeLabel: string) {
    super();
  }

  toDOM() {
    const span = document.createElement('span');
    span.className =
      'inline-block rounded border border-[#00f3ff]/35 bg-[#00f3ff]/12 px-1.5 font-mono text-[11px] text-[#00f3ff] align-middle';
    span.textContent = this.sizeLabel;
    return span;
  }

  eq(other: DataImageWidget) {
    return this.sizeLabel === other.sizeLabel;
  }
}

function buildDataImageDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const pattern = /!\[[^\]]*\]\((data:image\/[a-zA-Z0-9+.-]+;base64,[^)\s]+)\)/g;
  let lastEnd = -1;

  for (const { from, to } of view.visibleRanges) {
    const slice = view.state.sliceDoc(from, to);
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(slice)) !== null) {
      const url = match[1];
      if (url.length <= 80) continue;
      const relUrlStart = match[0].indexOf(url);
      if (relUrlStart < 0) continue;
      const absFrom = from + match.index + relUrlStart;
      const absTo = absFrom + url.length;
      if (absFrom < lastEnd) continue;
      lastEnd = absTo;
      const kb = Math.max(1, Math.round(url.length / 1024));
      builder.add(
        absFrom,
        absTo,
        Decoration.replace({ widget: new DataImageWidget(`data:image · ${kb}KB`) })
      );
    }
  }
  return builder.finish();
}

const collapseDataImagesPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildDataImageDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDataImageDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

function wrapEditorSelection(view: EditorView, before: string, after = ''): boolean {
  const sel = view.state.selection.main;
  const selected = view.state.sliceDoc(sel.from, sel.to);
  const replacement = `${before}${selected}${after}`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: replacement },
    selection: {
      anchor: sel.from + before.length,
      head: sel.from + before.length + selected.length,
    },
  });
  view.focus();
  return true;
}

const makeFontTheme = (fontSize: number) =>
  EditorView.theme({
    '&': { fontSize: `${fontSize}px` },
  });

const cyberEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: '#070b14',
    color: '#e2e8f0',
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
  const fontCompartment = useRef(new Compartment()).current;
  const syntaxCompartment = useRef(new Compartment()).current;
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

    const mdFormatKeymap = keymap.of([
      { key: 'Mod-b', run: (v) => wrapEditorSelection(v, '**', '**') },
      { key: 'Mod-i', run: (v) => wrapEditorSelection(v, '*', '*') },
      { key: 'Mod-k', run: (v) => wrapEditorSelection(v, '[', '](https://)') },
    ]);

    const state = EditorState.create({
      doc: doc.markdownText ?? '',
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        mdFormatKeymap,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        markdownLang(),
        syntaxCompartment.of(
          settings.theme === 'white' ? syntaxHighlighting(defaultHighlightStyle) : oneDark
        ),
        cyberEditorTheme,
        fontCompartment.of(makeFontTheme(settings.fontSize)),
        collapseDataImagesPlugin,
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

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        fontCompartment.reconfigure(makeFontTheme(settings.fontSize)),
        syntaxCompartment.reconfigure(
          settings.theme === 'white' ? syntaxHighlighting(defaultHighlightStyle) : oneDark
        ),
      ],
    });
  }, [settings.fontSize, settings.theme, fontCompartment, syntaxCompartment]);

  useEffect(() => {
    const root = previewRef.current;
    if (!root) return;
    const label = translate(lang, 'markdown.copyCode');
    root.querySelectorAll<HTMLButtonElement>('.omni-code-copy').forEach((btn) => {
      if (btn.dataset.copied !== '1') {
        btn.textContent = label;
      }
    });
  }, [renderedHtml, lang, markdownViewMode]);

  const insertSnippet = (before: string, after = '') => {
    const view = viewRef.current;
    if (!view) return;
    wrapEditorSelection(view, before, after);
  };

  const handlePreviewClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest('.omni-code-copy') as HTMLButtonElement | null;
    if (!btn) return;
    const codeText = btn.parentElement?.querySelector('pre code')?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(codeText);
      btn.dataset.copied = '1';
      btn.textContent = translate(lang, 'markdown.copied');
      setTimeout(() => {
        btn.dataset.copied = '0';
        btn.textContent = translate(lang, 'markdown.copyCode');
      }, 1500);
    } catch {
      // Clipboard API unavailable
    }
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
                title="Bold (Ctrl+B)"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('*', '*')}
                title="Italic (Ctrl+I)"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('~~', '~~')}
                title={translate(lang, 'markdown.strike')}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('- ', '')}
                title={translate(lang, 'markdown.bulletList')}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('- [ ] ', '')}
                title={translate(lang, 'markdown.checklist')}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00ff9d]"
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('> ', '')}
                title="Quote"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#ff007f]"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertSnippet('[', '](https://)')}
                title={`${translate(lang, 'markdown.link')} (Ctrl+K)`}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-[#00f3ff]"
              >
                <Link2 className="h-3.5 w-3.5" />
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
                onClick={() => insertSnippet('\n---\n', '')}
                title={translate(lang, 'markdown.divider')}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={async () => {
                  const img = await pickImageAsDataUrl();
                  if (img) insertSnippet(`\n![${img.name}](${img.dataUrl})\n`);
                }}
                title={translate(lang, 'markdown.embeddedImage')}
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
        className={`flex min-h-0 flex-1 print:block ${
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
            onClick={(e) => void handlePreviewClick(e)}
            className="print-area h-full min-w-0 flex-1 overflow-y-auto bg-[#05070e] px-8 py-8"
          >
            <article
              style={{ fontSize: `${settings.fontSize}px` }}
              className="omni-prose mx-auto max-w-3xl pb-24"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
