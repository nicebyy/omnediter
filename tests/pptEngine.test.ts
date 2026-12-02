import { describe, expect, it } from 'vitest';
import {
  createDefaultPptDocument,
  exportPptxBuffer,
  parsePptxBuffer,
} from '../src/core/pptEngine';

describe('PPTX Core Engine', () => {
  it('exports a PPTX deck and parses slides back', async () => {
    const deck = createDefaultPptDocument('Cyber Deck');
    const bytes = await exportPptxBuffer(deck);
    expect(bytes.byteLength).toBeGreaterThan(1000);

    const parsed = await parsePptxBuffer(bytes, 'Cyber Deck.pptx');
    expect(parsed.slides.length).toBe(1);
    expect(parsed.slides[0].elements.some((e) => e.text.includes('Cyber Deck'))).toBe(
      true
    );
  });
});
