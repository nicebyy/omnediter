import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import type { PptDocumentData, PptElement, PptSlide } from '../types/document';

function uid(prefix = 'ppt'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function extractTextRunsFromXml(xmlText: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const spNodes = Array.from(doc.getElementsByTagName('*')).filter(
    (el) => el.localName === 'sp'
  );

  const texts: string[] = [];
  for (const sp of spNodes) {
    const tNodes = Array.from(sp.getElementsByTagName('*')).filter(
      (el) => el.localName === 't'
    );
    const joined = tNodes.map((t) => t.textContent ?? '').join('').trim();
    if (joined) {
      texts.push(joined);
    }
  }

  return texts;
}

/**
 * Parse a .pptx file into an editable PptDocumentData slide deck.
 */
export async function parsePptxBuffer(
  bytes: Uint8Array,
  fileName: string
): Promise<PptDocumentData> {
  const zip = await JSZip.loadAsync(bytes);
  const slideKeys = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return na - nb;
    });

  const slides: PptSlide[] = [];

  for (let idx = 0; idx < slideKeys.length; idx++) {
    const key = slideKeys[idx];
    const slideNum = key.match(/slide(\d+)\.xml/i)?.[1] ?? String(idx + 1);
    const xml = await zip.files[key].async('string');
    const texts = extractTextRunsFromXml(xml);

    const noteKey = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    let notes = '';
    if (zip.files[noteKey]) {
      const noteXml = await zip.files[noteKey].async('string');
      notes = extractTextRunsFromXml(noteXml).join('\n');
    }

    const elements: PptElement[] = texts.map((text, tIdx) => ({
      id: uid('el'),
      kind: tIdx === 0 ? 'title' : 'body',
      text,
      x: 8,
      y: tIdx === 0 ? 10 : 28 + (tIdx - 1) * 20,
      w: 84,
      h: tIdx === 0 ? 16 : 22,
      color: tIdx === 0 ? '#00f3ff' : '#f1f5f9',
      fontSize: tIdx === 0 ? 28 : 18,
      bold: tIdx === 0,
    }));

    if (elements.length === 0) {
      elements.push({
        id: uid('el'),
        kind: 'title',
        text: `Slide ${idx + 1}`,
        x: 8,
        y: 12,
        w: 84,
        h: 18,
        color: '#00f3ff',
        fontSize: 28,
        bold: true,
      });
    }

    slides.push({
      id: uid('slide'),
      index: idx,
      background: '#0a0f1d',
      notes,
      elements,
    });
  }

  if (slides.length === 0) {
    return createDefaultPptDocument(fileName.replace(/\.pptx$/i, ''));
  }

  return {
    title: fileName.replace(/\.pptx$/i, ''),
    slides,
  };
}

/**
 * Export PptDocumentData into a real .pptx binary Uint8Array using pptxgenjs.
 */
export async function exportPptxBuffer(doc: PptDocumentData): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = doc.title;

  for (const slideData of doc.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: slideData.background.replace('#', '') };

    if (slideData.notes.trim()) {
      slide.addNotes(slideData.notes);
    }

    for (const el of slideData.elements) {
      const xInches = (el.x / 100) * 10;
      const yInches = (el.y / 100) * 5.625;
      const wInches = (el.w / 100) * 10;
      const hInches = (el.h / 100) * 5.625;

      if (el.kind === 'image' && el.imageDataUrl) {
        slide.addImage({
          data: el.imageDataUrl,
          x: xInches,
          y: yInches,
          w: wInches,
          h: hInches,
        });
      } else if (el.kind === 'shape') {
        slide.addText(el.text, {
          x: xInches,
          y: yInches,
          w: wInches,
          h: hInches,
          fontSize: el.fontSize,
          bold: Boolean(el.bold),
          color: el.color.replace('#', ''),
          fill: { color: '111A2E' },
          line: { color: '00F3FF', width: 1.5 },
          valign: 'middle',
          align: 'center',
        });
      } else {
        slide.addText(el.text, {
          x: xInches,
          y: yInches,
          w: wInches,
          h: hInches,
          fontSize: el.fontSize,
          bold: Boolean(el.bold),
          color: el.color.replace('#', ''),
          valign: 'top',
        });
      }
    }
  }

  const out = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  return out;
}

export function createDefaultPptDocument(title = '새 프레젠테이션'): PptDocumentData {
  return {
    title,
    slides: [
      {
        id: uid('slide'),
        index: 0,
        background: '#0a0f1d',
        notes: '오프닝 슬라이드 노트',
        elements: [
          {
            id: uid('el'),
            kind: 'title',
            text: title,
            x: 8,
            y: 16,
            w: 84,
            h: 18,
            color: '#00f3ff',
            fontSize: 32,
            bold: true,
          },
          {
            id: uid('el'),
            kind: 'body',
            text: 'OmniEditer Cyber Deck // 슬라이드를 자유롭게 편집하고 PPTX로 내보내세요.',
            x: 8,
            y: 42,
            w: 84,
            h: 24,
            color: '#e2e8f0',
            fontSize: 18,
          },
        ],
      },
    ],
  };
}
