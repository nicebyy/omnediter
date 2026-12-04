import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  applyPdfEdits,
  extractSinglePdfPage,
  inspectPdfPages,
  mergePdfBuffers,
} from '../src/core/pdfEngine';

async function createSamplePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Page ${i + 1}`, { x: 40, y: 500 });
  }
  return doc.save();
}

describe('PDF Core Engine (Acrobat features)', () => {
  it('merges multiple PDFs into one document', async () => {
    const pdfA = await createSamplePdf(2);
    const pdfB = await createSamplePdf(3);

    const merged = await mergePdfBuffers([pdfA, pdfB]);
    const pages = await inspectPdfPages(merged);
    expect(pages).toHaveLength(5);
  });

  it('applies rotation, deletion, reordering, and annotations', async () => {
    const src = await createSamplePdf(3);
    const pages = await inspectPdfPages(src);

    // Delete page 2 (index 1), rotate page 1 (index 0) by 90, reorder page 3 before page 1
    pages[1].deleted = true;
    pages[0].rotation = 90;
    const reordered = [pages[2], pages[1], pages[0]];

    const edited = await applyPdfEdits(src, reordered, [
      {
        id: 'ann-1',
        pageIndex: 0,
        type: 'watermark',
        text: 'CONFIDENTIAL',
        x: 0.5,
        y: 0.5,
        fontSize: 36,
        color: '#00f3ff',
      },
    ]);

    const resultPages = await inspectPdfPages(edited);
    expect(resultPages).toHaveLength(2);
    expect(resultPages[1].rotation).toBe(90);
  });

  it('extracts a single page into a standalone PDF', async () => {
    const src = await createSamplePdf(3);
    const single = await extractSinglePdfPage(src, 1, 180);
    const pages = await inspectPdfPages(single);
    expect(pages).toHaveLength(1);
    expect(pages[0].rotation).toBe(180);
  });

  it('embeds highlight rectangles and freehand draw strokes cleanly', async () => {
    const src = await createSamplePdf(1);
    const pages = await inspectPdfPages(src);

    const edited = await applyPdfEdits(src, pages, [
      {
        id: 'hl-1',
        pageIndex: 0,
        type: 'highlight',
        text: '',
        x: 0.1,
        y: 0.2,
        w: 0.4,
        h: 0.05,
        fontSize: 12,
        color: '#facc15',
      },
      {
        id: 'draw-1',
        pageIndex: 0,
        type: 'draw',
        text: '',
        x: 0.15,
        y: 0.3,
        fontSize: 3,
        color: '#ef4444',
        points: [
          { x: 0.15, y: 0.3 },
          { x: 0.25, y: 0.35 },
          { x: 0.4, y: 0.32 },
        ],
      },
    ]);

    const outPages = await inspectPdfPages(edited);
    expect(outPages).toHaveLength(1);
    expect(edited.byteLength).toBeGreaterThan(src.byteLength);
  });
});
