import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowDown,
  ArrowUp,
  Droplets,
  FileOutput,
  Files,
  RotateCcw,
  RotateCw,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  applyPdfEdits,
  extractSinglePdfPage,
  inspectPdfPages,
  mergePdfBuffers,
} from '../core/pdfEngine';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { downloadDataInBrowser, pickFilesInBrowser } from '../utils/filePicker';
import type { OpenDocument, PdfAnnotation, PdfPageMeta } from '../types/document';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewProps {
  doc: OpenDocument;
}

interface PdfThumbnailProps {
  pdfProxy: pdfjsLib.PDFDocumentProxy | null;
  pageNumber: number;
  rotation: number;
}

const PdfThumbnail: React.FC<PdfThumbnailProps> = ({
  pdfProxy,
  pageNumber,
  rotation,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !pdfProxy || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderThumb = async () => {
      const page = await pdfProxy.getPage(pageNumber);
      if (cancelled) return;

      const baseVp = page.getViewport({ scale: 1, rotation });
      const targetWidth = 112;
      const scale = targetWidth / baseVp.width;
      const viewport = page.getViewport({ scale, rotation });

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      renderTask = page.render({ canvasContext: ctx, viewport });
      try {
        await renderTask.promise;
      } catch {
        // Ignore cancellation
      }
    };

    void renderThumb();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [visible, pdfProxy, pageNumber, rotation]);

  return (
    <div
      ref={hostRef}
      className="flex min-h-[110px] w-full items-center justify-center overflow-hidden rounded border border-slate-700/80 bg-white/95"
    >
      <canvas ref={canvasRef} className="block max-w-full h-auto" />
    </div>
  );
};

export const PdfView: React.FC<PdfViewProps> = ({ doc }) => {
  const { settings, updatePdfState, showToast } = useAppStore();
  const lang = settings.language;

  const pages = doc.pdfPages ?? [];
  const annotations = doc.pdfAnnotations ?? [];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [textInput, setTextInput] = useState('');
  const [watermarkInput, setWatermarkInput] = useState('');
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!doc.pdfBytes) return;
    let cancelled = false;
    const copy = new Uint8Array(doc.pdfBytes);

    const task = pdfjsLib.getDocument({ data: copy });
    task.promise
      .then((loaded) => {
        if (!cancelled) setPdfProxy(loaded);
      })
      .catch(() => {
        if (!cancelled) setPdfProxy(null);
      });

    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [doc.pdfBytes, doc.id]);

  const activePage = pages[selectedIdx] ?? pages[0];

  useEffect(() => {
    if (!pdfProxy || !activePage || !mainCanvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const render = async () => {
      const page = await pdfProxy.getPage(activePage.originalIndex + 1);
      if (cancelled) return;

      const viewport = page.getViewport({
        scale: zoom,
        rotation: activePage.rotation,
      });

      const canvas = mainCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      renderTask = page.render({ canvasContext: ctx, viewport });
      try {
        await renderTask.promise;
      } catch {
        // Ignore cancellation errors when switching pages/zooming rapidly
      }
    };

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfProxy, activePage, zoom]);

  const updatePages = (nextPages: PdfPageMeta[]) => {
    updatePdfState(doc.id, nextPages, annotations);
  };

  const rotateSelected = (delta: number) => {
    if (!activePage) return;
    const next = pages.map((p, idx) =>
      idx === selectedIdx
        ? { ...p, rotation: (((p.rotation + delta) % 360) + 360) % 360 }
        : p
    );
    updatePages(next);
  };

  const toggleDeleteSelected = () => {
    if (!activePage) return;
    const next = pages.map((p, idx) =>
      idx === selectedIdx ? { ...p, deleted: !p.deleted } : p
    );
    updatePages(next);
  };

  const moveSelected = (dir: -1 | 1) => {
    const target = selectedIdx + dir;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    const [removed] = copy.splice(selectedIdx, 1);
    copy.splice(target, 0, removed);
    updatePages(copy);
    setSelectedIdx(target);
  };

  const addTextAnnotation = () => {
    if (!activePage || !textInput.trim()) return;
    const ann: PdfAnnotation = {
      id: `ann-${Date.now()}`,
      pageIndex: activePage.originalIndex,
      type: 'text',
      text: textInput.trim(),
      x: 0.12,
      y: 0.14 + (annotations.length % 6) * 0.08,
      fontSize: 16,
      color: '#ff007f',
    };
    updatePdfState(doc.id, pages, [...annotations, ann]);
    setTextInput('');
  };

  const addWatermark = () => {
    if (!watermarkInput.trim()) return;
    const newAnns: PdfAnnotation[] = pages
      .filter((p) => !p.deleted)
      .map((p) => ({
        id: `wm-${p.originalIndex}-${Date.now()}`,
        pageIndex: p.originalIndex,
        type: 'watermark',
        text: watermarkInput.trim(),
        x: 0.5,
        y: 0.5,
        fontSize: 42,
        color: '#00f3ff',
      }));
    updatePdfState(doc.id, pages, [...annotations, ...newAnns]);
    setWatermarkInput('');
  };

  const handleAppendMerge = async () => {
    if (!doc.pdfBytes) return;
    let extraBuffers: Uint8Array[] = [];

    if (window.omniAPI) {
      const res = await window.omniAPI.openMultiplePdfDialog();
      if (res.canceled || res.files.length === 0) return;
      extraBuffers = res.files.map((f) => new Uint8Array(f.data));
    } else {
      const files = await pickFilesInBrowser('.pdf', true);
      if (files.length === 0) return;
      extraBuffers = await Promise.all(
        files.map(async (f) => new Uint8Array(await f.arrayBuffer()))
      );
    }

    const currentEdited = await applyPdfEdits(doc.pdfBytes, pages, annotations);
    const merged = await mergePdfBuffers([currentEdited, ...extraBuffers]);
    const nextPages = await inspectPdfPages(merged);

    useAppStore.setState((s) => ({
      documents: s.documents.map((d) =>
        d.id === doc.id
          ? {
              ...d,
              pdfBytes: merged,
              pdfPages: nextPages,
              pdfAnnotations: [],
              isDirty: true,
              saveStatus: 'unsaved',
            }
          : d
      ),
    }));
    showToast(translate(lang, 'pdf.mergeSuccess', { count: extraBuffers.length + 1 }));
  };

  const handleExtractPage = async () => {
    if (!doc.pdfBytes || !activePage) return;
    const extracted = await extractSinglePdfPage(
      doc.pdfBytes,
      activePage.originalIndex,
      activePage.rotation
    );
    const defaultName = `${doc.name.replace(/\.pdf$/i, '')}-page-${selectedIdx + 1}.pdf`;

    if (window.omniAPI) {
      await window.omniAPI.saveFileAs(
        defaultName,
        [{ name: 'PDF Document', extensions: ['pdf'] }],
        extracted
      );
    } else {
      downloadDataInBrowser(extracted, defaultName, 'application/pdf');
    }
  };

  const pageAnnotations = activePage
    ? annotations.filter((a) => a.pageIndex === activePage.originalIndex)
    : [];

  return (
    <div className="flex h-full flex-col bg-[#05070e]">
      {/* Acrobat-style PDF Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#ff007f]/25 bg-[#0a0f1d]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => void handleAppendMerge()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#ff007f]/50 bg-[#ff007f]/15 px-2.5 py-1 text-xs font-semibold text-[#ff007f] hover:bg-[#ff007f]/25"
          >
            <Files className="h-3.5 w-3.5" />
            {translate(lang, 'pdf.mergePdfs')}
          </button>

          <button
            onClick={() => void handleExtractPage()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#00f3ff]/40 bg-[#00f3ff]/10 px-2.5 py-1 text-xs font-medium text-[#00f3ff] hover:bg-[#00f3ff]/20"
          >
            <FileOutput className="h-3.5 w-3.5" />
            {translate(lang, 'pdf.splitExtract')}
          </button>

          <div className="mx-1 h-4 w-px bg-slate-800" />

          <button
            onClick={() => rotateSelected(-90)}
            title={translate(lang, 'pdf.rotateLeft')}
            className="rounded border border-slate-800 p-1.5 text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => rotateSelected(90)}
            title={translate(lang, 'pdf.rotateRight')}
            className="rounded border border-slate-800 p-1.5 text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => moveSelected(-1)}
            title={translate(lang, 'pdf.moveUp')}
            className="rounded border border-slate-800 p-1.5 text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => moveSelected(1)}
            title={translate(lang, 'pdf.moveDown')}
            className="rounded border border-slate-800 p-1.5 text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={toggleDeleteSelected}
            title={
              activePage?.deleted
                ? translate(lang, 'pdf.restorePage')
                : translate(lang, 'pdf.deletePage')
            }
            className={`rounded border p-1.5 transition ${
              activePage?.deleted
                ? 'border-[#00ff9d]/50 bg-[#00ff9d]/15 text-[#00ff9d]'
                : 'border-slate-800 text-slate-300 hover:border-[#ff007f]/50 hover:text-[#ff007f]'
            }`}
          >
            {activePage?.deleted ? (
              <Undo2 className="h-3.5 w-3.5" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Annotation & Watermark & Zoom */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-1.5 py-0.5">
            <Type className="h-3.5 w-3.5 text-[#ff007f]" />
            <input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={translate(lang, 'pdf.annotationPlaceholder')}
              className="w-32 bg-transparent text-xs text-white outline-none placeholder:text-slate-600"
            />
            <button
              onClick={addTextAnnotation}
              className="rounded bg-[#ff007f]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#ff007f] hover:bg-[#ff007f]/35"
            >
              +
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-1.5 py-0.5">
            <Droplets className="h-3.5 w-3.5 text-[#00f3ff]" />
            <input
              value={watermarkInput}
              onChange={(e) => setWatermarkInput(e.target.value)}
              placeholder={translate(lang, 'pdf.watermarkPlaceholder')}
              className="w-28 bg-transparent text-xs text-white outline-none placeholder:text-slate-600"
            />
            <button
              onClick={addWatermark}
              className="rounded bg-[#00f3ff]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#00f3ff] hover:bg-[#00f3ff]/35"
            >
              +
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
              className="rounded border border-slate-800 p-1 text-slate-300 hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-xs text-[#00f3ff]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, z + 0.15))}
              className="rounded border border-slate-800 p-1 text-slate-300 hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Page Organizer Strip + Canvas */}
      <div className="flex min-h-0 flex-1">
        {/* Left Page Strip */}
        <div className="no-print w-44 shrink-0 overflow-y-auto border-r border-slate-800/90 bg-[#070b14] p-2.5 space-y-2">
          {pages.map((p, idx) => (
            <button
              key={p.id}
              onClick={() => setSelectedIdx(idx)}
              className={`flex w-full flex-col items-center gap-1.5 rounded-xl border p-2.5 transition ${
                idx === selectedIdx
                  ? 'border-[#00f3ff] bg-[#00f3ff]/10 shadow-[0_0_12px_rgba(0,243,255,0.2)]'
                  : 'border-slate-800 bg-[#0a0f1d] hover:border-slate-700'
              } ${p.deleted ? 'opacity-40 line-through' : ''}`}
            >
              <PdfThumbnail
                pdfProxy={pdfProxy}
                pageNumber={p.originalIndex + 1}
                rotation={p.rotation}
              />
              <div className="flex w-full items-center justify-between font-mono text-[10px] text-slate-400">
                <span>{translate(lang, 'pdf.pageLabel', { num: idx + 1 })}</span>
                <span>{p.rotation}°</span>
              </div>
            </button>
          ))}
        </div>

        {/* Center PDF Canvas */}
        <div className="print-area flex-1 overflow-auto bg-[#05070e] p-8 flex justify-center items-start">
          {activePage ? (
            <div className="relative inline-block shadow-[0_0_40px_rgba(0,0,0,0.75)] border border-[#00f3ff]/30 bg-white">
              <canvas ref={mainCanvasRef} className="block" />
              {/* Overlay preview of pending annotations */}
              {pageAnnotations.map((ann) =>
                ann.type === 'watermark' ? (
                  <div
                    key={ann.id}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <span className="-rotate-35 font-bold tracking-widest text-4xl text-[#00f3ff]/35 select-none">
                      {ann.text}
                    </span>
                  </div>
                ) : (
                  <div
                    key={ann.id}
                    style={{
                      left: `${ann.x * 100}%`,
                      top: `${ann.y * 100}%`,
                      color: ann.color,
                    }}
                    className="pointer-events-none absolute font-bold text-sm drop-shadow"
                  >
                    {ann.text}
                  </div>
                )
              )}
              {activePage.deleted && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/70 font-mono text-lg font-bold text-[#ff007f]">
                  DELETED PAGE
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
