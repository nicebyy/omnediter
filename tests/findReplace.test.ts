import { describe, expect, it } from 'vitest';
import {
  findTextMatches,
  replaceAllText,
  replaceInHwpData,
  replaceInPdfAnnotations,
  replaceInPptData,
  replaceNthMatch,
} from '../src/core/findReplace';
import { createDefaultHwpDocument } from '../src/core/hwpEngine';
import { createDefaultPptDocument } from '../src/core/pptEngine';

describe('Find & Replace Core Engine', () => {
  it('finds case-insensitive and case-sensitive matches', () => {
    const ci = findTextMatches('Cyber cyber CYBER', 'cyber', false);
    const cs = findTextMatches('Cyber cyber CYBER', 'cyber', true);
    expect(ci).toHaveLength(3);
    expect(cs).toHaveLength(1);
  });

  it('replaces single nth match and all matches in text', () => {
    const nth = replaceNthMatch('foo bar foo', 'foo', 'baz', 1);
    expect(nth).toEqual({ nextText: 'foo bar baz', replaced: true });

    const all = replaceAllText('foo bar foo', 'foo', 'baz');
    expect(all).toEqual({ nextText: 'baz bar baz', count: 2 });
  });

  it('replaces text inside HWP, PPTX, and PDF annotations', () => {
    const hwp = createDefaultHwpDocument('테스트 문서');
    const hwpRes = replaceInHwpData(hwp, '테스트', '검증');
    expect(hwpRes.count).toBeGreaterThanOrEqual(2);
    expect(hwpRes.nextData.title).toBe('검증 문서');

    const ppt = createDefaultPptDocument('Old Deck');
    const pptRes = replaceInPptData(ppt, 'Old', 'New');
    expect(pptRes.count).toBeGreaterThanOrEqual(1);
    expect(pptRes.nextData.slides[0].elements[0].text).toBe('New Deck');

    const pdfRes = replaceInPdfAnnotations(
      [
        {
          id: '1',
          pageIndex: 0,
          type: 'text',
          text: 'Hello PDF',
          x: 0.1,
          y: 0.1,
          fontSize: 14,
          color: '#000',
        },
      ],
      'Hello',
      'Hi'
    );
    expect(pdfRes.count).toBe(1);
    expect(pdfRes.nextAnnotations[0].text).toBe('Hi PDF');
  });
});
