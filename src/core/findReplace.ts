import type { HwpDocumentData, PdfAnnotation, PptDocumentData } from '../types/document';

export interface FindMatch {
  index: number;
  start: number;
  end: number;
  preview: string;
}

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findTextMatches(
  text: string,
  query: string,
  caseSensitive = false
): FindMatch[] {
  if (!query) return [];
  const flags = caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(escapeRegExp(query), flags);
  const matches: FindMatch[] = [];
  let m: RegExpExecArray | null;
  let idx = 0;

  while ((m = regex.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const snippetStart = Math.max(0, start - 16);
    const snippetEnd = Math.min(text.length, end + 16);
    matches.push({
      index: idx++,
      start,
      end,
      preview: text.slice(snippetStart, snippetEnd),
    });
    if (m[0].length === 0) regex.lastIndex++;
  }

  return matches;
}

export function replaceAllText(
  text: string,
  query: string,
  replacement: string,
  caseSensitive = false
): { nextText: string; count: number } {
  if (!query) return { nextText: text, count: 0 };
  const flags = caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(escapeRegExp(query), flags);
  let count = 0;
  const nextText = text.replace(regex, () => {
    count++;
    return replacement;
  });
  return { nextText, count };
}

export function replaceNthMatch(
  text: string,
  query: string,
  replacement: string,
  targetIndex: number,
  caseSensitive = false
): { nextText: string; replaced: boolean } {
  if (!query) return { nextText: text, replaced: false };
  const flags = caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(escapeRegExp(query), flags);
  let current = 0;
  let replaced = false;
  const nextText = text.replace(regex, (match) => {
    if (current++ === targetIndex) {
      replaced = true;
      return replacement;
    }
    return match;
  });
  return { nextText, replaced };
}

export function replaceInHwpData(
  data: HwpDocumentData,
  query: string,
  replacement: string,
  caseSensitive = false
): { nextData: HwpDocumentData; count: number } {
  if (!query) return { nextData: data, count: 0 };
  let total = 0;

  const titleRes = replaceAllText(data.title, query, replacement, caseSensitive);
  total += titleRes.count;

  const blocks = data.blocks.map((b) => {
    const textRes = replaceAllText(b.text, query, replacement, caseSensitive);
    total += textRes.count;
    let rows = b.rows;
    if (rows) {
      rows = rows.map((row) =>
        row.map((cell) => {
          const cellRes = replaceAllText(cell, query, replacement, caseSensitive);
          total += cellRes.count;
          return cellRes.nextText;
        })
      );
    }
    return { ...b, text: textRes.nextText, rows };
  });

  return {
    nextData: { ...data, title: titleRes.nextText, blocks },
    count: total,
  };
}

export function replaceInPptData(
  data: PptDocumentData,
  query: string,
  replacement: string,
  caseSensitive = false
): { nextData: PptDocumentData; count: number } {
  if (!query) return { nextData: data, count: 0 };
  let total = 0;

  const slides = data.slides.map((slide) => {
    const notesRes = replaceAllText(slide.notes, query, replacement, caseSensitive);
    total += notesRes.count;
    const elements = slide.elements.map((el) => {
      const elRes = replaceAllText(el.text, query, replacement, caseSensitive);
      total += elRes.count;
      return { ...el, text: elRes.nextText };
    });
    return { ...slide, notes: notesRes.nextText, elements };
  });

  return { nextData: { ...data, slides }, count: total };
}

export function replaceInPdfAnnotations(
  annotations: PdfAnnotation[],
  query: string,
  replacement: string,
  caseSensitive = false
): { nextAnnotations: PdfAnnotation[]; count: number } {
  if (!query) return { nextAnnotations: annotations, count: 0 };
  let total = 0;
  const nextAnnotations = annotations.map((ann) => {
    if (ann.type === 'image') return ann;
    const res = replaceAllText(ann.text, query, replacement, caseSensitive);
    total += res.count;
    return { ...ann, text: res.nextText };
  });
  return { nextAnnotations, count: total };
}
