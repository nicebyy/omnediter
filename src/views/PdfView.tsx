import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowDown,
  ArrowUp,
  Droplets,
  FileOutput,
  Files,
  Highlighter,
  ImagePlus,
  MousePointer2,
  Move,
  Pen,
  RotateCcw,
  RotateCw,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import {
  applyPdfEdits,
  extractSinglePdfPage,
  inspectPdfPages,
  mergePdfBuffers,
} from '../core/pdfEngine';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { pickFilesInBrowser, pickImageAsDataUrl } from '../utils/filePicker';
import type { LanguageCode, OpenDocument, PdfAnnotation, PdfPageMeta } from '../types/document';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewProps {
  doc: OpenDocument;
}

type PdfEditTool = 'select' | 'text' | 'highlight' | 'draw';

const PDF_FONT_MALGUN = "'Malgun Gothic', 'Apple SD Gothic Neo', 'Pretendard Variable', sans-serif";
const PDF_FONT_DOTUM = "'Dotum', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
const PDF_FONT_GULIM = "'Gulim', 'Dotum', 'Apple SD Gothic Neo', sans-serif";
const PDF_FONT_BATANG = "'Batang', 'Noto Serif KR', Georgia, serif";

const PDF_FONT_OPTIONS = [
  { labelKey: 'pdf.fontMalgun', value: PDF_FONT_MALGUN },
  { labelKey: 'pdf.fontDotum', value: PDF_FONT_DOTUM },
  { labelKey: 'pdf.fontGulim', value: PDF_FONT_GULIM },
  { labelKey: 'pdf.fontBatang', value: PDF_FONT_BATANG },
] as const;

interface TextItemMeta {
  str: string;
  normY: number;
  fontSizePt: number;
  fontFamily: string;
  fontWeight: 'normal' | 'bold';
  displayFontName: string;
}

function mapPdfFont(rawFontName: string, styleFontFamily?: string): {
  fontFamily: string;
  fontWeight: 'normal' | 'bold';
  displayFontName: string;
} {
  const cleaned = rawFontName.replace(/^[A-Z]{6}\+/, '').trim();
  const isObfuscated = !cleaned || /^g_d\d+_f\d+$/i.test(cleaned);
  const displayFontName = isObfuscated ? styleFontFamily || 'sans-serif' : cleaned;
  const name = cleaned.toLowerCase();
  const fontWeight: 'normal' | 'bold' = /bold|black|heavy|demi|700|800/i.test(rawFontName)
    ? 'bold'
    : 'normal';
  if (/batang|myeongjo|gungsuh|times|georgia/i.test(name) || styleFontFamily === 'serif') {
    return { fontFamily: PDF_FONT_BATANG, fontWeight, displayFontName };
  }
  if (/gulim/i.test(name)) {
    return { fontFamily: PDF_FONT_GULIM, fontWeight, displayFontName };
  }
  if (/dotum|hcrdotum|hygothic/i.test(name)) {
    return { fontFamily: PDF_FONT_DOTUM, fontWeight, displayFontName };
  }
  if (/malgun|nanum|pretendard|noto/i.test(name)) {
    return { fontFamily: PDF_FONT_MALGUN, fontWeight, displayFontName };
  }
  return { fontFamily: PDF_FONT_DOTUM, fontWeight, displayFontName };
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
      const scale = 112 / baseVp.width;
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
      <canvas ref={canvasRef} className="block h-auto max-w-full" />
    </div>
  );
};

interface PdfPageCanvasProps {
  lang: LanguageCode;
  pdfProxy: pdfjsLib.PDFDocumentProxy | null;
  pageMeta: PdfPageMeta;
  zoom: number;
  editTool: PdfEditTool;
  annotations: PdfAnnotation[];
  selectedAnnId: string | null;
  findQuery: string;
  findCaseSensitive: boolean;
  onSelectAnn: (id: string | null) => void;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onPlaceText: (
    originalIndex: number,
    x: number,
    y: number,
    preset?: {
      text: string;
      w?: number;
      h?: number;
      fontSize?: number;
      fontFamily?: string;
      fontWeight?: 'normal' | 'bold';
      bgColor?: string;
      color?: string;
    }
  ) => void;
  onUpdateAnn: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnn: (id: string) => void;
  onVisible: () => void;
  registerRef: (el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  lang,
  pdfProxy,
  pageMeta,
  zoom,
  editTool,
  annotations,
  selectedAnnId,
  findQuery,
  findCaseSensitive,
  onSelectAnn,
  onAddAnnotation,
  onPlaceText,
  onUpdateAnn,
  onDeleteAnn,
  onVisible,
  registerRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const textItemsMetaRef = useRef<TextItemMeta[]>([]);
  const [inView, setInView] = useState(false);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number } | null>(null);
  const [textRenderedTick, setTextRenderedTick] = useState(0);
  const [draftRect, setDraftRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [inlineDraft, setInlineDraft] = useState<{
    initialText: string;
    text: string;
    x: number;
    y: number;
    w: number;
    h: number;
    fontSize: number;
    fontFamily: string;
    fontWeight: 'normal' | 'bold';
    bgColor: string;
    color: string;
  } | null>(null);
  const [selectionPill, setSelectionPill] = useState<{
    text: string;
    x: number;
    y: number;
    w: number;
    h: number;
    fontSize: number;
    fontFamily: string;
    fontWeight: 'normal' | 'bold';
    displayFontName: string;
    color: string;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (entry.intersectionRatio >= 0.45) {
              onVisible();
            }
          }
        }
      },
      { rootMargin: '250px', threshold: [0.05, 0.45] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible]);

  useEffect(() => {
    if (!inView || !pdfProxy || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let textLayer: pdfjsLib.TextLayer | null = null;

    const renderPage = async () => {
      const page = await pdfProxy.getPage(pageMeta.originalIndex + 1);
      if (cancelled) return;

      const viewport = page.getViewport({
        scale: zoom,
        rotation: pageMeta.rotation,
      });

      if (!cancelled) {
        setBaseSize({ w: viewport.width / zoom, h: viewport.height / zoom });
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      renderTask = page.render({ canvasContext: ctx, viewport });
      try {
        await renderTask.promise;
        if (cancelled || !textLayerRef.current) return;

        const layerEl = textLayerRef.current;
        layerEl.innerHTML = '';
        layerEl.style.setProperty('--scale-factor', String(viewport.scale));
        layerEl.style.setProperty('--total-scale-factor', String(viewport.scale));

        textLayer = new pdfjsLib.TextLayer({
          textContentSource: page.streamTextContent(),
          container: layerEl,
          viewport,
        });
        await textLayer.render();
        if (!cancelled) {
          try {
            const viewport1 = page.getViewport({
              scale: 1,
              rotation: pageMeta.rotation,
            });
            const tc = await page.getTextContent();
            const extracted: TextItemMeta[] = [];
            for (const it of tc.items) {
              if (!('str' in it) || !it.str.trim()) continue;
              const fontSizePt =
                Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10;
              const tx = pdfjsLib.Util.transform(viewport1.transform, it.transform);
              const normY = viewport1.height > 0 ? tx[5] / viewport1.height : 0;
              let rawFont = '';
              try {
                if (page.commonObjs.has(it.fontName)) {
                  rawFont =
                    (page.commonObjs.get(it.fontName) as { name?: string })?.name ?? '';
                }
              } catch {
                // Ignore unloaded font obj
              }
              const styleFamily = tc.styles?.[it.fontName]?.fontFamily;
              const mapped = mapPdfFont(rawFont, styleFamily);
              extracted.push({
                str: it.str,
                normY,
                fontSizePt: fontSizePt > 2 ? fontSizePt : 11,
                fontFamily: mapped.fontFamily,
                fontWeight: mapped.fontWeight,
                displayFontName: mapped.displayFontName,
              });
            }
            textItemsMetaRef.current = extracted;
          } catch {
            textItemsMetaRef.current = [];
          }

          layerEl.querySelectorAll('span').forEach((span) => {
            const raw = span.textContent ?? '';
            if (raw.length >= 2 && raw.trim() === '') {
              span.style.userSelect = 'none';
              span.style.pointerEvents = 'none';
            }
          });
          setTextRenderedTick((t) => t + 1);
        }
      } catch {
        // Ignore cancellation
      }
    };

    const timer = setTimeout(() => {
      void renderPage();
    }, baseSize ? 120 : 0);

    return () => {
      clearTimeout(timer);
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, pdfProxy, pageMeta.originalIndex, pageMeta.rotation, zoom]);

  // Highlight matching text spans when Find bar is active
  useEffect(() => {
    const layerEl = textLayerRef.current;
    if (!layerEl) return;
    const trimmed = findQuery.trim();
    const needle = findCaseSensitive ? trimmed : trimmed.toLowerCase();
    const spans = layerEl.querySelectorAll('span');
    spans.forEach((span) => {
      if (!needle) {
        span.classList.remove('pdf-search-hit');
        return;
      }
      const txt = span.textContent ?? '';
      const hay = findCaseSensitive ? txt : txt.toLowerCase();
      span.classList.toggle('pdf-search-hit', hay.includes(needle));
    });
  }, [findQuery, findCaseSensitive, textRenderedTick]);

  const captureSelectionFromLayer = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !containerRef.current || !textLayerRef.current) {
      setSelectionPill(null);
      return;
    }
    const text = sel.toString().trim();
    if (!text) {
      setSelectionPill(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!textLayerRef.current.contains(range.commonAncestorContainer)) {
      setSelectionPill(null);
      return;
    }
    const containerRect = containerRef.current.getBoundingClientRect();
    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 1 && r.height > 2
    );
    const baseRect = clientRects[0] ?? range.getBoundingClientRect();
    if (baseRect.width <= 0 || baseRect.height <= 0) {
      setSelectionPill(null);
      return;
    }

    // Merge rects belonging to the first selected visual line only so multi-line drags don't wipe out borders
    const sameLineRects = clientRects.filter(
      (r) => Math.abs(r.top - baseRect.top) < baseRect.height * 0.65
    );
    const left = Math.min(...sameLineRects.map((r) => r.left));
    const top = Math.min(...sameLineRects.map((r) => r.top));
    const right = Math.max(...sameLineRects.map((r) => r.right));
    const bottom = Math.max(...sameLineRects.map((r) => r.bottom));
    const lineW = right - left;
    const lineH = bottom - top;

    const firstLineText = text.split(/\r?\n/)[0]?.trim() || text;
    const nx = Math.max(0, (left - containerRect.left) / containerRect.width);
    const ny = Math.max(0, (top - containerRect.top) / containerRect.height);
    const nw = Math.min(0.95, lineW / containerRect.width);
    const nh = Math.min(0.95, lineH / containerRect.height);
    const approxBaselineY = Math.max(0, (top + lineH * 0.75 - containerRect.top) / containerRect.height);

    const anchorEl =
      range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement);
    const computedPx = anchorEl ? parseFloat(window.getComputedStyle(anchorEl).fontSize) : NaN;
    const fallbackPt =
      Number.isFinite(computedPx) && computedPx > 4
        ? (computedPx / zoom) * 0.9
        : (lineH / zoom) * 0.78;
    const metaMatch = findMatchingTextMeta(firstLineText, approxBaselineY);
    const baseFontSize = Math.max(
      8,
      Math.min(48, Math.round((metaMatch?.fontSizePt ?? fallbackPt) * 10) / 10)
    );

    setSelectionPill({
      text: firstLineText,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      fontSize: baseFontSize,
      fontFamily: metaMatch?.fontFamily ?? PDF_FONT_DOTUM,
      fontWeight: metaMatch?.fontWeight ?? 'normal',
      displayFontName: metaMatch?.displayFontName ?? 'sans-serif',
      color: sampleFgHex(nx, ny, nw, nh),
    });
  };

  const sampleBgHex = (normX: number, normY: number): string => {
    const canvas = canvasRef.current;
    if (!canvas) return '#ffffff';
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#ffffff';
    try {
      const cx = Math.max(2, Math.min(canvas.width - 3, Math.round(normX * canvas.width) - 2));
      const cy = Math.max(2, Math.min(canvas.height - 3, Math.round(normY * canvas.height)));
      const data = ctx.getImageData(cx - 2, cy - 2, 5, 5).data;
      let bestSum = -1;
      let bestRgb: [number, number, number] = [255, 255, 255];
      for (let i = 0; i < data.length; i += 4) {
        const sum = data[i] + data[i + 1] + data[i + 2];
        if (sum > bestSum) {
          bestSum = sum;
          bestRgb = [data[i], data[i + 1], data[i + 2]];
        }
      }
      const toHex = (n: number) => n.toString(16).padStart(2, '0');
      return `#${toHex(bestRgb[0])}${toHex(bestRgb[1])}${toHex(bestRgb[2])}`;
    } catch {
      return '#ffffff';
    }
  };

  const sampleFgHex = (normX: number, normY: number, normW: number, normH: number): string => {
    const canvas = canvasRef.current;
    if (!canvas) return '#111827';
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#111827';
    try {
      const x0 = Math.max(0, Math.floor(normX * canvas.width));
      const y0 = Math.max(0, Math.floor(normY * canvas.height));
      const w = Math.max(1, Math.min(canvas.width - x0, Math.ceil(normW * canvas.width)));
      const h = Math.max(1, Math.min(canvas.height - y0, Math.ceil(normH * canvas.height)));
      const data = ctx.getImageData(x0, y0, w, h).data;
      let darkestSum = 999;
      let darkest: [number, number, number] = [17, 24, 39];
      for (let i = 0; i < data.length; i += 4) {
        const sum = data[i] + data[i + 1] + data[i + 2];
        if (sum < darkestSum) {
          darkestSum = sum;
          darkest = [data[i], data[i + 1], data[i + 2]];
        }
      }
      if (darkestSum > 450) return '#111827';
      const toHex = (n: number) => n.toString(16).padStart(2, '0');
      return `#${toHex(darkest[0])}${toHex(darkest[1])}${toHex(darkest[2])}`;
    } catch {
      return '#111827';
    }
  };

  const findMatchingTextMeta = (txt: string, approxNormY?: number): TextItemMeta | null => {
    const target = txt.trim();
    if (!target) return null;
    const exactMatches = textItemsMetaRef.current.filter((m) => m.str.trim() === target);
    const partialMatches =
      exactMatches.length > 0
        ? exactMatches
        : textItemsMetaRef.current.filter(
            (m) =>
              m.str.trim().length > 1 &&
              (target.includes(m.str.trim()) || m.str.includes(target))
          );
    if (partialMatches.length === 0) return null;
    if (typeof approxNormY !== 'number') return partialMatches[0];
    return partialMatches.reduce((best, cur) =>
      Math.abs(cur.normY - approxNormY) < Math.abs(best.normY - approxNormY) ? cur : best
    );
  };

  const commitInPlaceSelection = () => {
    if (!selectionPill) return;
    setInlineDraft({
      initialText: selectionPill.text,
      text: selectionPill.text,
      x: selectionPill.x,
      y: selectionPill.y,
      w: selectionPill.w,
      h: selectionPill.h,
      fontSize: selectionPill.fontSize,
      fontFamily: selectionPill.fontFamily,
      fontWeight: selectionPill.fontWeight,
      bgColor: sampleBgHex(selectionPill.x, selectionPill.y),
      color: selectionPill.color,
    });
    window.getSelection()?.removeAllRanges();
    setSelectionPill(null);
  };

  const commitInlineDraft = (finalText: string) => {
    if (!inlineDraft) return;
    if (finalText && finalText !== inlineDraft.initialText) {
      onPlaceText(pageMeta.originalIndex, inlineDraft.x, inlineDraft.y, {
        text: finalText,
        w: inlineDraft.w,
        h: inlineDraft.h,
        fontSize: inlineDraft.fontSize,
        fontFamily: inlineDraft.fontFamily,
        fontWeight: inlineDraft.fontWeight,
        bgColor: inlineDraft.bgColor,
        color: inlineDraft.color,
      });
    }
    setInlineDraft(null);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (editTool !== 'text' || !containerRef.current) {
      if (editTool === 'select') onSelectAnn(null);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0.02, Math.min(0.85, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.02, Math.min(0.92, (e.clientY - rect.top) / rect.height));
    onPlaceText(pageMeta.originalIndex, x, y, {
      text: '텍스트',
      bgColor: sampleBgHex(x, y),
    });
  };

  const handleToolPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((editTool !== 'highlight' && editTool !== 'draw') || !containerRef.current) return;
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = containerRef.current.getBoundingClientRect();
    const toNorm = (cx: number, cy: number) => ({
      x: Math.max(0, Math.min(1, (cx - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (cy - rect.top) / rect.height)),
    });
    const startPt = toNorm(e.clientX, e.clientY);

    if (editTool === 'highlight') {
      let currentBox = { x: startPt.x, y: startPt.y, w: 0, h: 0 };
      setDraftRect(currentBox);
      const onMove = (ev: PointerEvent) => {
        const cur = toNorm(ev.clientX, ev.clientY);
        currentBox = {
          x: Math.min(startPt.x, cur.x),
          y: Math.min(startPt.y, cur.y),
          w: Math.abs(cur.x - startPt.x),
          h: Math.abs(cur.y - startPt.y),
        };
        setDraftRect(currentBox);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraftRect(null);
        if (currentBox.w > 0.01 && currentBox.h > 0.005) {
          onAddAnnotation({
            id: `hl-${Date.now()}`,
            pageIndex: pageMeta.originalIndex,
            type: 'highlight',
            text: '',
            x: currentBox.x,
            y: currentBox.y,
            w: currentBox.w,
            h: currentBox.h,
            fontSize: 12,
            color: '#facc15',
          });
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    const pts: Array<{ x: number; y: number }> = [startPt];
    setDraftPoints([...pts]);
    const onMove = (ev: PointerEvent) => {
      const cur = toNorm(ev.clientX, ev.clientY);
      const last = pts[pts.length - 1];
      if (Math.abs(cur.x - last.x) + Math.abs(cur.y - last.y) > 0.003) {
        pts.push(cur);
        setDraftPoints([...pts]);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDraftPoints(null);
      if (pts.length >= 2) {
        onAddAnnotation({
          id: `draw-${Date.now()}`,
          pageIndex: pageMeta.originalIndex,
          type: 'draw',
          text: '',
          x: pts[0].x,
          y: pts[0].y,
          fontSize: 3,
          color: '#ef4444',
          points: pts,
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || !textLayerRef.current) return;
    const target = e.target as HTMLElement;
    if (!textLayerRef.current.contains(target) || target.tagName !== 'SPAN') return;
    const text = target.textContent?.trim();
    if (!text) return;

    const containerRect = containerRef.current.getBoundingClientRect();
    const spanRect = target.getBoundingClientRect();
    const nx = Math.max(0, (spanRect.left - containerRect.left) / containerRect.width);
    const ny = Math.max(0, (spanRect.top - containerRect.top) / containerRect.height);
    const nw = spanRect.width / containerRect.width;
    const nh = spanRect.height / containerRect.height;
    const approxBaselineY = Math.max(0, (spanRect.top + spanRect.height * 0.75 - containerRect.top) / containerRect.height);

    const computedPx = parseFloat(window.getComputedStyle(target).fontSize);
    const fallbackPt = Number.isFinite(computedPx) && computedPx > 4 ? (computedPx / zoom) * 0.9 : (spanRect.height / zoom) * 0.78;
    const metaMatch = findMatchingTextMeta(text, approxBaselineY);
    const baseFontSize = Math.max(
      8,
      Math.min(48, Math.round((metaMatch?.fontSizePt ?? fallbackPt) * 10) / 10)
    );

    window.getSelection()?.removeAllRanges();
    setSelectionPill(null);
    setInlineDraft({
      initialText: text,
      text,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      fontSize: baseFontSize,
      fontFamily: metaMatch?.fontFamily ?? PDF_FONT_DOTUM,
      fontWeight: metaMatch?.fontWeight ?? 'normal',
      bgColor: sampleBgHex(nx, ny),
      color: sampleFgHex(nx, ny, nw, nh),
    });
  };

  const startDrag = (e: React.PointerEvent, ann: PdfAnnotation) => {
    e.stopPropagation();
    onSelectAnn(ann.id);
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = ann.x;
    const origY = ann.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      onUpdateAnn(ann.id, {
        x: Math.max(0, Math.min(0.95, origX + dx)),
        y: Math.max(0, Math.min(0.95, origY + dy)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const pageAnns = annotations.filter((a) => a.pageIndex === pageMeta.originalIndex);
  const drawAnns = pageAnns.filter((a) => a.type === 'draw' && a.points && a.points.length >= 2);
  const selectedDraw = drawAnns.find((a) => a.id === selectedAnnId);

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
        registerRef(el);
      }}
      onClick={handleCanvasClick}
      onPointerDown={handleToolPointerDown}
      onDoubleClick={handleDoubleClick}
      onMouseUp={captureSelectionFromLayer}
      className={`relative mx-auto mb-6 inline-block border border-[#00f3ff]/30 bg-white shadow-[0_0_35px_rgba(0,0,0,0.7)] ${
        editTool !== 'select' ? 'cursor-crosshair select-none' : 'cursor-default'
      }`}
    >
      <canvas
        ref={canvasRef}
        style={
          baseSize
            ? { width: `${baseSize.w * zoom}px`, height: `${baseSize.h * zoom}px` }
            : undefined
        }
        className="block"
      />
      <div
        ref={textLayerRef}
        className={`textLayer pdf-text-layer ${
          editTool !== 'select' ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      />

      {/* SVG Layer for Freehand Pen Strokes */}
      {(drawAnns.length > 0 || (draftPoints && draftPoints.length >= 2)) && (
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          {drawAnns.map((ann) => {
            const isSel = ann.id === selectedAnnId;
            const ptsStr = ann.points!
              .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
              .join(' ');
            return (
              <polyline
                key={ann.id}
                points={ptsStr}
                fill="none"
                stroke={ann.color || '#ef4444'}
                strokeWidth={(ann.fontSize || 3) * zoom}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                onClick={(e) => {
                  if (editTool !== 'select') return;
                  e.stopPropagation();
                  onSelectAnn(ann.id);
                }}
                style={{
                  cursor: editTool === 'select' ? 'pointer' : 'crosshair',
                  pointerEvents: editTool === 'select' ? 'stroke' : 'none',
                }}
                opacity={isSel ? 1 : 0.9}
              />
            );
          })}
          {draftPoints && draftPoints.length >= 2 && (
            <polyline
              points={draftPoints
                .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#ef4444"
              strokeWidth={3 * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}

      {selectedDraw && selectedDraw.points && selectedDraw.points.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteAnn(selectedDraw.id);
          }}
          style={{
            left: `${selectedDraw.points[0].x * 100}%`,
            top: `${selectedDraw.points[0].y * 100}%`,
          }}
          className="no-print absolute z-20 -translate-x-1/2 -translate-y-full rounded-full bg-[#ff007f] p-1 text-white shadow"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}

      {/* Live Highlight Drag Preview */}
      {draftRect && (
        <div
          style={{
            left: `${draftRect.x * 100}%`,
            top: `${draftRect.y * 100}%`,
            width: `${draftRect.w * 100}%`,
            height: `${draftRect.h * 100}%`,
            backgroundColor: 'rgba(250, 204, 21, 0.35)',
          }}
          className="pointer-events-none absolute z-10 border border-yellow-400/70"
        />
      )}

      {/* Floating Font Inspector & In-Place Edit Pill when PDF text is selected */}
      {selectionPill && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(72, selectionPill.x * 100)}%`,
            top: `${Math.max(2, selectionPill.y * 100 - 1)}%`,
          }}
          className="no-print absolute z-30 flex -translate-y-full items-center gap-2 whitespace-nowrap rounded-lg border border-[#00f3ff]/70 bg-[#0a0f1d]/96 px-2.5 py-1 font-mono text-[11px] text-slate-200 shadow-[0_0_16px_rgba(0,243,255,0.35)] backdrop-blur-md"
        >
          <span className="inline-flex items-center gap-1 text-slate-300">
            <span
              style={{ backgroundColor: selectionPill.color }}
              className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
            />
            <span className="text-[10px] text-slate-400">{selectionPill.color}</span>
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-semibold text-[#00f3ff]">
            {selectionPill.displayFontName}
          </span>
          <span className="text-[#00ff9d]">{selectionPill.fontSize}pt</span>
          <span className="rounded bg-slate-800 px-1 py-0.2 text-[10px] text-slate-300">
            {selectionPill.fontWeight === 'bold'
              ? translate(lang, 'pdf.fontBold')
              : translate(lang, 'pdf.fontRegular')}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              commitInPlaceSelection();
            }}
            className="ml-1 rounded bg-[#00f3ff]/20 px-2 py-0.5 font-semibold text-[#00f3ff] transition hover:bg-[#00f3ff]/35"
          >
            {translate(lang, 'pdf.editText')}
          </button>
        </div>
      )}

      {/* Interactive Annotations & Images */}
      {pageAnns.map((ann) => {
        const isSelected = ann.id === selectedAnnId;
        if (ann.type === 'draw') return null;

        if (ann.type === 'highlight') {
          return (
            <div
              key={ann.id}
              onClick={(e) => {
                if (editTool !== 'select') return;
                e.stopPropagation();
                onSelectAnn(ann.id);
              }}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${(ann.w ?? 0.2) * 100}%`,
                height: `${(ann.h ?? 0.03) * 100}%`,
                backgroundColor: `${ann.color || '#facc15'}59`,
              }}
              className={`absolute z-10 ${
                editTool === 'select' ? 'cursor-pointer' : 'pointer-events-none'
              } ${
                isSelected ? 'ring-2 ring-[#ff007f]' : 'hover:ring-1 hover:ring-[#00f3ff]'
              }`}
            >
              {isSelected && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnn(ann.id);
                  }}
                  className="no-print absolute -top-2.5 -right-2.5 rounded-full bg-[#ff007f] p-1 text-white shadow"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        }

        if (ann.type === 'watermark') {
          return (
            <div
              key={ann.id}
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            >
              <span className="-rotate-35 select-none text-4xl font-bold tracking-widest text-[#00f3ff]/35">
                {ann.text}
              </span>
            </div>
          );
        }

        if (ann.type === 'image' && ann.imageDataUrl) {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startDrag(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${(ann.w ?? 0.25) * 100}%`,
                height: `${(ann.h ?? 0.2) * 100}%`,
              }}
              className={`absolute z-10 cursor-move select-none ${
                isSelected ? 'ring-2 ring-[#ff007f]' : 'hover:ring-1 hover:ring-[#00f3ff]'
              }`}
            >
              <img
                src={ann.imageDataUrl}
                alt=""
                draggable={false}
                className="h-full w-full object-contain"
              />
              {isSelected && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnn(ann.id);
                  }}
                  className="no-print absolute -top-2.5 -right-2.5 rounded-full bg-[#ff007f] p-1 text-white shadow"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        }

        return (
          <React.Fragment key={ann.id}>
            {ann.coverBg && ann.w && ann.h && (
              <div
                style={{
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  width: `${ann.w * 100}%`,
                  height: `${ann.h * 100}%`,
                  backgroundColor: ann.bgColor ?? '#ffffff',
                }}
                className="pointer-events-none absolute z-10"
              />
            )}
            <div
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                height: ann.h ? `${ann.h * 100}%` : undefined,
                display: 'inline-flex',
                alignItems: 'center',
              }}
              className="absolute z-10"
            >
              {isSelected && (
                <button
                  type="button"
                  onPointerDown={(e) => startDrag(e, ann)}
                  onMouseDown={(e) => e.preventDefault()}
                  className="no-print absolute -top-5 left-0 flex cursor-move items-center gap-0.5 rounded bg-[#0a0f1d] px-1 py-0.5 text-[10px] text-[#00f3ff] shadow ring-1 ring-[#00f3ff]/60"
                >
                  <Move className="h-2.5 w-2.5" />
                </button>
              )}
              <span
                contentEditable
                suppressContentEditableWarning
                spellCheck={false}
                ref={(el) => {
                  if (el && el.textContent !== ann.text) {
                    el.textContent = ann.text;
                  }
                  if (el && isSelected && document.activeElement !== el) {
                    el.focus();
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAnn(ann.id);
                }}
                onInput={(e) => {
                  onUpdateAnn(ann.id, { text: e.currentTarget.textContent ?? '' });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    onSelectAnn(null);
                    e.currentTarget.blur();
                  } else if (
                    (e.key === 'Backspace' || e.key === 'Delete') &&
                    (e.currentTarget.textContent ?? '') === ''
                  ) {
                    e.preventDefault();
                    onDeleteAnn(ann.id);
                  }
                }}
                style={{
                  minWidth: '6px',
                  padding: '0 1px',
                  backgroundColor: ann.coverBg ? ann.bgColor ?? '#ffffff' : 'transparent',
                  color: ann.color,
                  fontSize: `${ann.fontSize * zoom}px`,
                  fontFamily: ann.fontFamily || PDF_FONT_DOTUM,
                  fontWeight: ann.fontWeight === 'bold' ? 700 : 400,
                  lineHeight: 1,
                }}
                className={`inline-block whitespace-pre text-left outline-none ${
                  isSelected
                    ? 'border-b border-[#00f3ff]/70 caret-[#00f3ff]'
                    : 'border-b border-transparent'
                }`}
              />
            </div>
          </React.Fragment>
        );
      })}

      {/* Transient Inline Edit Draft (cancels cleanly on Esc or unchanged blur) */}
      {inlineDraft && (
        <>
          <div
            style={{
              left: `${inlineDraft.x * 100}%`,
              top: `${inlineDraft.y * 100}%`,
              width: `${inlineDraft.w * 100}%`,
              height: `${inlineDraft.h * 100}%`,
              backgroundColor: inlineDraft.bgColor,
            }}
            className="pointer-events-none absolute z-20"
          />
          <div
            style={{
              left: `${inlineDraft.x * 100}%`,
              top: `${inlineDraft.y * 100}%`,
              height: `${inlineDraft.h * 100}%`,
              display: 'inline-flex',
              alignItems: 'center',
            }}
            className="absolute z-20"
          >
            <span
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              ref={(el) => {
                if (el && el.dataset.init !== '1') {
                  el.dataset.init = '1';
                  el.textContent = inlineDraft.text;
                  el.focus();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setInlineDraft(null);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  commitInlineDraft(e.currentTarget.textContent ?? '');
                }
              }}
              onBlur={(e) => {
                commitInlineDraft(e.currentTarget.textContent ?? '');
              }}
              style={{
                minWidth: '6px',
                padding: '0 1px',
                backgroundColor: inlineDraft.bgColor,
                color: inlineDraft.color,
                fontSize: `${inlineDraft.fontSize * zoom}px`,
                fontFamily: inlineDraft.fontFamily,
                fontWeight: inlineDraft.fontWeight === 'bold' ? 700 : 400,
                lineHeight: 1,
              }}
              className="inline-block whitespace-pre border-b border-[#00f3ff] text-left caret-[#00f3ff] outline-none"
            />
          </div>
        </>
      )}

      {pageMeta.deleted && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 font-mono text-lg font-bold text-[#ff007f]">
          DELETED
        </div>
      )}
    </div>
  );
};

export const PdfView: React.FC<PdfViewProps> = ({ doc }) => {
  const {
    settings,
    zoom,
    findQuery,
    findCaseSensitive,
    setPdfEditing,
    updatePdfState,
    showToast,
  } = useAppStore();
  const lang = settings.language;

  const pages = doc.pdfPages ?? [];
  const annotations = doc.pdfAnnotations ?? [];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pageJumpInput, setPageJumpInput] = useState('1');
  const [editTool, setEditTool] = useState<PdfEditTool>('select');
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [watermarkInput, setWatermarkInput] = useState('');
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const watermarkRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPageJumpInput(String(selectedIdx + 1));
  }, [selectedIdx]);

  useEffect(() => {
    if (!watermarkOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (watermarkRef.current && !watermarkRef.current.contains(e.target as Node)) {
        setWatermarkOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [watermarkOpen]);

  useEffect(() => {
    setPdfEditing(editTool !== 'select' || selectedAnnId !== null);
    return () => setPdfEditing(false);
  }, [editTool, selectedAnnId, setPdfEditing]);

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
  const selectedAnn = annotations.find((a) => a.id === selectedAnnId) ?? null;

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

  const handlePlaceText = (
    originalIndex: number,
    x: number,
    y: number,
    preset?: {
      text: string;
      w?: number;
      h?: number;
      fontSize?: number;
      fontFamily?: string;
      fontWeight?: 'normal' | 'bold';
      bgColor?: string;
      color?: string;
    }
  ) => {
    const ann: PdfAnnotation = {
      id: `txt-${Date.now()}`,
      pageIndex: originalIndex,
      type: 'text',
      text: preset?.text ?? '텍스트',
      x,
      y,
      w: preset?.w,
      h: preset?.h,
      coverBg: true,
      bgColor: preset?.bgColor ?? '#ffffff',
      fontSize: preset?.fontSize ?? 14,
      fontFamily: preset?.fontFamily ?? PDF_FONT_DOTUM,
      fontWeight: preset?.fontWeight ?? 'normal',
      color: preset?.color ?? '#111827',
    };
    updatePdfState(doc.id, pages, [...annotations, ann]);
    setSelectedAnnId(ann.id);
    setEditTool('select');
  };

  const handleAddAnnotation = (ann: PdfAnnotation) => {
    updatePdfState(doc.id, pages, [...annotations, ann]);
    setSelectedAnnId(ann.id);
  };

  const handleInsertImage = async () => {
    if (!activePage) return;
    const picked = await pickImageAsDataUrl();
    if (!picked) return;
    const ann: PdfAnnotation = {
      id: `img-${Date.now()}`,
      pageIndex: activePage.originalIndex,
      type: 'image',
      text: picked.name,
      x: 0.15,
      y: 0.15,
      w: 0.3,
      h: 0.22,
      imageDataUrl: picked.dataUrl,
      fontSize: 14,
      color: '#00f3ff',
    };
    updatePdfState(doc.id, pages, [...annotations, ann]);
    setSelectedAnnId(ann.id);
  };

  const updateAnnotation = (id: string, patch: Partial<PdfAnnotation>) => {
    updatePdfState(
      doc.id,
      pages,
      annotations.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );
  };

  const deleteAnnotation = (id: string) => {
    updatePdfState(
      doc.id,
      pages,
      annotations.filter((a) => a.id !== id)
    );
    if (selectedAnnId === id) setSelectedAnnId(null);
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
    setWatermarkOpen(false);
  };

  const clearWatermarks = () => {
    updatePdfState(
      doc.id,
      pages,
      annotations.filter((a) => a.type !== 'watermark')
    );
    setWatermarkOpen(false);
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
      const res = await window.omniAPI.saveFileAs(
        defaultName,
        [{ name: 'PDF Document', extensions: ['pdf'] }],
        extracted
      );
      if (!res.canceled && !res.error) {
        showToast(`${res.fileName ?? defaultName}`, res.filePath ?? null);
      }
    }
  };

  const scrollToPage = (idx: number) => {
    setSelectedIdx(idx);
    pageRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    const onJump = (e: Event) => {
      const idx = (e as CustomEvent<{ pageIndex: number }>).detail?.pageIndex;
      if (typeof idx === 'number') {
        scrollToPage(idx);
      }
    };
    window.addEventListener('omni:pdf-jump-page', onJump);
    return () => window.removeEventListener('omni:pdf-jump-page', onJump);
  }, []);

  return (
    <div className="flex h-full flex-col bg-[#05070e]">
      {/* Acrobat PDF Edit Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#ff007f]/25 bg-[#0a0f1d]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setEditTool('select')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
              editTool === 'select'
                ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
                : 'border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            선택
          </button>

          <button
            onClick={() => setEditTool('text')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
              editTool === 'text'
                ? 'border-[#ff007f] bg-[#ff007f]/20 text-[#ff007f]'
                : 'border-slate-800 text-slate-300 hover:border-[#ff007f]/50 hover:text-[#ff007f]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            텍스트 추가·수정
          </button>

          <button
            onClick={() => setEditTool('highlight')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
              editTool === 'highlight'
                ? 'border-yellow-400 bg-yellow-400/20 text-yellow-300'
                : 'border-slate-800 text-slate-300 hover:border-yellow-400/50 hover:text-yellow-300'
            }`}
          >
            <Highlighter className="h-3.5 w-3.5" />
            {translate(lang, 'pdf.highlight')}
          </button>

          <button
            onClick={() => setEditTool('draw')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
              editTool === 'draw'
                ? 'border-[#ff007f] bg-[#ff007f]/20 text-[#ff007f]'
                : 'border-slate-800 text-slate-300 hover:border-[#ff007f]/50 hover:text-[#ff007f]'
            }`}
          >
            <Pen className="h-3.5 w-3.5" />
            {translate(lang, 'pdf.draw')}
          </button>

          <button
            onClick={() => void handleInsertImage()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 px-2 py-1 text-xs text-slate-300 hover:border-[#00ff9d]/50 hover:text-[#00ff9d]"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            이미지 삽입
          </button>

          <div ref={watermarkRef} className="relative">
            <button
              onClick={() => setWatermarkOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
                watermarkOpen
                  ? 'border-[#00f3ff] bg-[#00f3ff]/15 text-[#00f3ff]'
                  : 'border-slate-800 text-slate-300 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" />
              워터마크
            </button>

            {watermarkOpen && (
              <div className="absolute left-0 z-40 mt-2 w-60 rounded-xl border border-[#00f3ff]/40 bg-[#0a0f1d]/98 p-2.5 shadow-[0_0_25px_rgba(0,243,255,0.2)] backdrop-blur-md">
                <div className="flex items-center gap-1.5">
                  <input
                    value={watermarkInput}
                    onChange={(e) => setWatermarkInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addWatermark();
                    }}
                    placeholder={translate(lang, 'pdf.watermarkPlaceholder')}
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-[#05070e] px-2 py-1 text-xs text-white outline-none focus:border-[#00f3ff]"
                  />
                  <button
                    onClick={addWatermark}
                    className="rounded bg-[#00f3ff]/20 px-2.5 py-1 text-xs font-semibold text-[#00f3ff] hover:bg-[#00f3ff]/35"
                  >
                    적용
                  </button>
                </div>
                {annotations.some((a) => a.type === 'watermark') && (
                  <button
                    onClick={clearWatermarks}
                    className="mt-2 w-full rounded border border-[#ff007f]/40 bg-[#ff007f]/10 py-1 text-[11px] text-[#ff007f] hover:bg-[#ff007f]/20"
                  >
                    기존 워터마크 모두 제거
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mx-1 h-4 w-px bg-slate-800" />

          <button
            onClick={() => void handleAppendMerge()}
            className="inline-flex items-center gap-1 rounded-md border border-[#ff007f]/40 bg-[#ff007f]/10 px-2 py-1 text-xs font-medium text-[#ff007f] hover:bg-[#ff007f]/20"
          >
            <Files className="h-3.5 w-3.5" />
            {translate(lang, 'pdf.mergePdfs')}
          </button>

          <button
            onClick={() => void handleExtractPage()}
            className="inline-flex items-center gap-1 rounded-md border border-[#00f3ff]/35 bg-[#00f3ff]/10 px-2 py-1 text-xs text-[#00f3ff] hover:bg-[#00f3ff]/20"
          >
            <FileOutput className="h-3.5 w-3.5" />
            추출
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

        {/* Selected Element Inspector + Watermark + Zoom */}
        <div className="flex flex-wrap items-center gap-2">
          {selectedAnn && selectedAnn.type === 'text' && (
            <div className="flex items-center gap-1.5 rounded-md border border-[#00f3ff]/40 bg-[#05070e] px-2 py-0.5 text-[11px]">
              <select
                value={selectedAnn.fontFamily || PDF_FONT_DOTUM}
                onChange={(e) =>
                  updateAnnotation(selectedAnn.id, { fontFamily: e.target.value })
                }
                className="rounded border border-slate-800 bg-[#0a0f1d] px-1.5 py-0.5 text-[11px] text-slate-200 outline-none focus:border-[#00f3ff]"
              >
                {PDF_FONT_OPTIONS.map((opt) => (
                  <option key={opt.labelKey} value={opt.value}>
                    {translate(lang, opt.labelKey)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  updateAnnotation(selectedAnn.id, {
                    fontWeight: selectedAnn.fontWeight === 'bold' ? 'normal' : 'bold',
                  })
                }
                className={`rounded border px-1.5 py-0.5 font-serif text-[11px] font-bold transition ${
                  selectedAnn.fontWeight === 'bold'
                    ? 'border-[#00f3ff] bg-[#00f3ff]/20 text-[#00f3ff]'
                    : 'border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                B
              </button>
              <input
                type="number"
                min={6}
                max={72}
                step={0.5}
                value={selectedAnn.fontSize}
                onChange={(e) =>
                  updateAnnotation(selectedAnn.id, {
                    fontSize: Number(e.target.value) || 11,
                  })
                }
                className="w-12 bg-transparent font-mono text-white outline-none"
              />
              <input
                type="color"
                value={selectedAnn.color}
                onChange={(e) =>
                  updateAnnotation(selectedAnn.id, { color: e.target.value })
                }
                className="h-5 w-6 cursor-pointer bg-transparent"
              />
              <label className="flex cursor-pointer items-center gap-1 text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(selectedAnn.coverBg)}
                  onChange={(e) =>
                    updateAnnotation(selectedAnn.id, { coverBg: e.target.checked })
                  }
                  className="accent-[#00f3ff]"
                />
                배경덮기
              </label>
              <button
                type="button"
                onClick={() => deleteAnnotation(selectedAnn.id)}
                className="rounded p-0.5 text-slate-400 hover:text-[#ff007f]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}

          {selectedAnn && (selectedAnn.type === 'highlight' || selectedAnn.type === 'draw') && (
            <div className="flex items-center gap-1.5 rounded-md border border-[#ff007f]/40 bg-[#05070e] px-2 py-0.5 text-[11px]">
              <input
                type="color"
                value={selectedAnn.color}
                onChange={(e) =>
                  updateAnnotation(selectedAnn.id, { color: e.target.value })
                }
                className="h-5 w-6 cursor-pointer bg-transparent"
              />
              <button
                type="button"
                onClick={() => deleteAnnotation(selectedAnn.id)}
                className="rounded p-0.5 text-slate-400 hover:text-[#ff007f]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}

          {selectedAnn && selectedAnn.type === 'image' && (
            <div className="flex items-center gap-1.5 rounded-md border border-[#00ff9d]/40 bg-[#05070e] px-2 py-0.5 text-[11px] text-slate-300">
              <span>크기</span>
              <input
                type="range"
                min={10}
                max={90}
                value={Math.round((selectedAnn.w ?? 0.3) * 100)}
                onChange={(e) => {
                  const ratio = Number(e.target.value) / 100;
                  updateAnnotation(selectedAnn.id, { w: ratio, h: ratio * 0.75 });
                }}
                className="w-20 accent-[#00ff9d]"
              />
            </div>
          )}

          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2 py-0.5 font-mono text-xs text-slate-400">
            <input
              value={pageJumpInput}
              onChange={(e) => setPageJumpInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const num = parseInt(pageJumpInput, 10);
                  if (!Number.isNaN(num) && num >= 1 && num <= pages.length) {
                    scrollToPage(num - 1);
                  }
                }
              }}
              className="w-8 bg-transparent text-center text-[#00f3ff] outline-none"
            />
            <span>/ {pages.length}</span>
          </div>
        </div>
      </div>

      {/* Main Split: Thumbnail Strip + Continuous Scroll PDF Pages */}
      <div className="flex min-h-0 flex-1">
        {/* Left Thumbnail Strip */}
        <div className="no-print w-44 shrink-0 space-y-2 overflow-y-auto border-r border-slate-800/90 bg-[#070b14] p-2.5">
          {pages.map((p, idx) => (
            <button
              key={p.id}
              onClick={() => scrollToPage(idx)}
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

        {/* Continuous Scrollable PDF Workspace */}
        <div className="print-area flex-1 overflow-auto bg-[#05070e] p-6 text-center">
          {pages.map((pageMeta, idx) => (
            <div key={pageMeta.id} className="block">
              <PdfPageCanvas
                lang={lang}
                pdfProxy={pdfProxy}
                pageMeta={pageMeta}
                zoom={zoom}
                editTool={editTool}
                annotations={annotations}
                selectedAnnId={selectedAnnId}
                findQuery={findQuery}
                findCaseSensitive={findCaseSensitive}
                onSelectAnn={setSelectedAnnId}
                onAddAnnotation={handleAddAnnotation}
                onPlaceText={handlePlaceText}
                onUpdateAnn={updateAnnotation}
                onDeleteAnn={deleteAnnotation}
                onVisible={() => setSelectedIdx(idx)}
                registerRef={(el) => {
                  pageRefs.current[idx] = el;
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
