import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfAnnotation, PdfPageMeta } from '../types/document';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 0.95, 1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0.95,
    Number.isFinite(b) ? b : 1,
  ];
}

/**
 * Inspect PDF bytes and extract page metadata for the editor/organizer.
 * Falls back to pdfjs-dist when pdf-lib encounters non-standard/encrypted XRef structures.
 */
export async function inspectPdfPages(bytes: Uint8Array): Promise<PdfPageMeta[]> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return doc.getPages().map((page, index) => {
      const { width, height } = page.getSize();
      const rot = page.getRotation().angle % 360;
      return {
        id: `pdf-page-${index}-${Math.random().toString(36).slice(2, 7)}`,
        originalIndex: index,
        rotation: rot < 0 ? rot + 360 : rot,
        deleted: false,
        width,
        height,
      };
    });
  } catch {
    const task = pdfjsLib.getDocument({
      data: new Uint8Array(bytes),
    });
    const proxy = await task.promise;
    try {
      const pages: PdfPageMeta[] = [];
      for (let i = 0; i < proxy.numPages; i++) {
        const page = await proxy.getPage(i + 1);
        const vp = page.getViewport({ scale: 1 });
        const rot = (page.rotate ?? 0) % 360;
        pages.push({
          id: `pdf-page-${i}-${Math.random().toString(36).slice(2, 7)}`,
          originalIndex: i,
          rotation: rot < 0 ? rot + 360 : rot,
          deleted: false,
          width: vp.width,
          height: vp.height,
        });
      }
      return pages;
    } finally {
      await task.destroy();
    }
  }
}

/**
 * Merge multiple PDF files into a single PDF document (Adobe Acrobat Combine Files).
 */
export async function mergePdfBuffers(buffers: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();

  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    for (const page of copied) {
      merged.addPage(page);
    }
  }

  return merged.save();
}

async function dataUrlToBytes(dataUrl: string): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const isPng = dataUrl.startsWith('data:image/png');
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { bytes, isPng };
}

/**
 * Apply page reordering, deletions, rotations, text edits, image insertions, and watermarks.
 */
export async function applyPdfEdits(
  sourceBytes: Uint8Array,
  pages: PdfPageMeta[],
  annotations: PdfAnnotation[]
): Promise<Uint8Array> {
  const activePages = pages.filter((p) => !p.deleted);
  if (activePages.length === 0) {
    throw new Error('Cannot save PDF with 0 active pages.');
  }

  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.HelveticaBold);

  let copiedPages: ReturnType<PDFDocument['addPage']>[] = [];
  try {
    const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
    copiedPages = await outDoc.copyPages(
      srcDoc,
      activePages.map((p) => p.originalIndex)
    );
    copiedPages.forEach((page, idx) => {
      page.setRotation(degrees(activePages[idx].rotation));
      outDoc.addPage(page);
    });
  } catch {
    // Fallback for non-standard/encrypted PDFs: rasterize pages via pdfjs-dist
    const task = pdfjsLib.getDocument({ data: new Uint8Array(sourceBytes) });
    const proxy = await task.promise;
    try {
      for (const meta of activePages) {
        const pdfPage = await proxy.getPage(meta.originalIndex + 1);
        const vp = pdfPage.getViewport({ scale: 2, rotation: meta.rotation });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width;
        canvas.height = vp.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
          const { bytes } = await dataUrlToBytes(canvas.toDataURL('image/png'));
          const img = await outDoc.embedPng(bytes);
          const page = outDoc.addPage([vp.width / 2, vp.height / 2]);
          page.drawImage(img, { x: 0, y: 0, width: vp.width / 2, height: vp.height / 2 });
          copiedPages.push(page);
        }
      }
    } finally {
      await task.destroy();
    }
  }

  for (let outIndex = 0; outIndex < copiedPages.length; outIndex++) {
    const page = copiedPages[outIndex];
    const meta = activePages[outIndex];
    const { width, height } = page.getSize();
    const pageAnnotations = annotations.filter((a) => a.pageIndex === meta.originalIndex);

    for (const ann of pageAnnotations) {
      if (ann.type === 'image' && ann.imageDataUrl) {
        try {
          const { bytes, isPng } = await dataUrlToBytes(ann.imageDataUrl);
          const embedded = isPng ? await outDoc.embedPng(bytes) : await outDoc.embedJpg(bytes);
          const w = (ann.w ?? 0.25) * width;
          const h = (ann.h ?? 0.2) * height;
          const px = ann.x * width;
          const py = height - ann.y * height - h;
          page.drawImage(embedded, { x: px, y: py, width: w, height: h });
        } catch {
          // Skip invalid image
        }
        continue;
      }

      const [r, g, b] = hexToRgbTuple(ann.color);

      if (ann.type === 'highlight') {
        const w = Math.max(4, (ann.w ?? 0.2) * width);
        const h = Math.max(4, (ann.h ?? 0.03) * height);
        const px = ann.x * width;
        const py = height - ann.y * height - h;
        page.drawRectangle({
          x: px,
          y: py,
          width: w,
          height: h,
          color: rgb(r, g, b),
          opacity: 0.35,
        });
        continue;
      }

      if (ann.type === 'draw' && ann.points && ann.points.length >= 2) {
        const thickness = Math.max(1, Math.min(8, ann.fontSize || 2.5));
        for (let i = 1; i < ann.points.length; i++) {
          const p1 = ann.points[i - 1];
          const p2 = ann.points[i];
          page.drawLine({
            start: { x: p1.x * width, y: height - p1.y * height },
            end: { x: p2.x * width, y: height - p2.y * height },
            thickness,
            color: rgb(r, g, b),
            opacity: 0.9,
          });
        }
        continue;
      }

      if (ann.type === 'watermark') {
        const safeText = ann.text.replace(/[^\x20-\x7E]/g, '?') || 'NOTE';
        page.drawText(safeText, {
          x: width * 0.2,
          y: height * 0.45,
          size: Math.max(28, ann.fontSize),
          font,
          color: rgb(r, g, b),
          opacity: 0.28,
          rotate: degrees(35),
        });
      } else {
        const fontSize = ann.fontSize || 14;
        const px = Math.max(4, Math.min(width - 20, ann.x * width));
        const boxH = ann.h ? ann.h * height : fontSize * 1.25;
        const boxW = ann.w
          ? Math.max(ann.w * width, ann.text.length * fontSize * 0.65)
          : Math.max(24, ann.text.length * fontSize * 0.65 + 8);
        const py = Math.max(4, Math.min(height - boxH, (1 - ann.y) * height - boxH));

        if (ann.coverBg) {
          const [br, bg, bb] = ann.bgColor ? hexToRgbTuple(ann.bgColor) : [1, 1, 1];
          page.drawRectangle({
            x: px - 1,
            y: py - 1,
            width: boxW + 2,
            height: boxH + 2,
            color: rgb(br, bg, bb),
          });
        }

        const hasNonAscii = /[^\x20-\x7E]/.test(ann.text);
        if (hasNonAscii && typeof document !== 'undefined') {
          const scale = 3;
          const c = document.createElement('canvas');
          c.width = Math.max(10, Math.ceil((boxW + 8) * scale));
          c.height = Math.max(10, Math.ceil((boxH + 6) * scale));
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.scale(scale, scale);
            ctx.fillStyle = ann.color || '#111827';
            const weight = ann.fontWeight === 'bold' ? '700 ' : '';
            const family = ann.fontFamily || '"Malgun Gothic", "Pretendard Variable", sans-serif';
            ctx.font = `${weight}${fontSize}px ${family}`;
            ctx.textBaseline = 'top';
            ctx.fillText(ann.text, 0, 2);
            const { bytes } = await dataUrlToBytes(c.toDataURL('image/png'));
            const img = await outDoc.embedPng(bytes);
            page.drawImage(img, {
              x: px,
              y: py,
              width: c.width / scale,
              height: c.height / scale,
            });
          }
        } else {
          const safeText = ann.text.replace(/[^\x20-\x7E]/g, '?') || ' ';
          page.drawText(safeText, {
            x: px,
            y: py + 2,
            size: fontSize,
            font,
            color: rgb(r, g, b),
          });
        }
      }
    }
  }

  return outDoc.save();
}

/**
 * Extract a single page from a PDF into a new standalone PDF document.
 */
export async function extractSinglePdfPage(
  sourceBytes: Uint8Array,
  originalIndex: number,
  rotation = 0
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const [page] = await outDoc.copyPages(srcDoc, [originalIndex]);
  page.setRotation(degrees(rotation));
  outDoc.addPage(page);
  return outDoc.save();
}
