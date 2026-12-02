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
      const safeText = ann.text.replace(/[^\x20-\x7E]/g, '?') || 'NOTE';

      if (ann.type === 'watermark') {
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
        const px = Math.max(8, Math.min(width - 40, ann.x * width));
        const py = Math.max(12, Math.min(height - 20, (1 - ann.y) * height - fontSize));
        if (ann.coverBg) {
          const boxW = Math.max(60, safeText.length * fontSize * 0.62 + 12);
          page.drawRectangle({
            x: px - 4,
            y: py - 4,
            width: boxW,
            height: fontSize + 10,
            color: rgb(1, 1, 1),
          });
        }
        page.drawText(safeText, {
          x: px,
          y: py,
          size: fontSize,
          font,
          color: rgb(r, g, b),
        });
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
