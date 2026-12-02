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

/**
 * Apply page reordering, deletions, rotations, and text/stamp/watermark annotations.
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

  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.HelveticaBold);

  const copiedPages = await outDoc.copyPages(
    srcDoc,
    activePages.map((p) => p.originalIndex)
  );

  copiedPages.forEach((page, outIndex) => {
    const meta = activePages[outIndex];
    page.setRotation(degrees(meta.rotation));

    const { width, height } = page.getSize();
    const pageAnnotations = annotations.filter((a) => a.pageIndex === meta.originalIndex);

    for (const ann of pageAnnotations) {
      const [r, g, b] = hexToRgbTuple(ann.color);
      // Note: pdf-lib only embeds WinAnsi for StandardFonts; strip non-WinAnsi fallback safely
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
        const px = Math.max(12, Math.min(width - 40, ann.x * width));
        const py = Math.max(12, Math.min(height - 20, (1 - ann.y) * height));
        page.drawText(safeText, {
          x: px,
          y: py,
          size: ann.fontSize || 14,
          font,
          color: rgb(r, g, b),
        });
      }
    }

    outDoc.addPage(page);
  });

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
