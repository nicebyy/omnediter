import { describe, expect, it } from 'vitest';
import {
  createDefaultHwpDocument,
  decodeHwp5SectionRecords,
  exportHwpAsMarkdown,
  exportHwpxBuffer,
  parseHwpBuffer,
} from '../src/core/hwpEngine';

describe('HWP / HWPX Core Engine', () => {
  it('exports HWPX and parses it back cleanly', async () => {
    const doc = createDefaultHwpDocument('테스트 한글 문서');
    doc.blocks.push({
      id: 'b2',
      type: 'paragraph',
      text: '두 번째 문단입니다.',
      align: 'left',
    });

    const bytes = await exportHwpxBuffer(doc);
    const parsed = await parseHwpBuffer(bytes, '테스트.hwpx');

    expect(parsed.format).toBe('hwpx');
    expect(parsed.blocks.some((b) => b.text.includes('두 번째 문단입니다.'))).toBe(true);
  });

  it('decodes HWP5 binary HWPTAG_PARA_TEXT records', () => {
    const sample = '안녕하세요';
    const textBytes = sample.length * 2;
    const buf = new Uint8Array(4 + textBytes);
    const view = new DataView(buf.buffer);
    // tagId = 67, level = 0, size = textBytes
    const header = 67 | (textBytes << 20);
    view.setUint32(0, header, true);
    for (let i = 0; i < sample.length; i++) {
      view.setUint16(4 + i * 2, sample.charCodeAt(i), true);
    }

    const paragraphs = decodeHwp5SectionRecords(buf);
    expect(paragraphs).toEqual(['안녕하세요']);
  });

  it('converts HWP document to Markdown', () => {
    const doc = createDefaultHwpDocument('제목');
    const md = exportHwpAsMarkdown(doc);
    expect(md).toContain('# 제목');
  });
});
