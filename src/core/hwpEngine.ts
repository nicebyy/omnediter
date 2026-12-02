import * as CFB from 'cfb';
import JSZip from 'jszip';
import pako from 'pako';
import type { HwpBlock, HwpDocumentData } from '../types/document';

const HWPTAG_PARA_TEXT = 67;

function uid(prefix = 'hwp'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Decode HWP5 BodyText section binary stream into paragraph strings.
 * HWP5 records use a 32-bit header: tagId (10 bits), level (10 bits), size (12 bits).
 */
export function decodeHwp5SectionRecords(raw: Uint8Array): string[] {
  const paragraphs: string[] = [];
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let offset = 0;

  while (offset + 4 <= raw.byteLength) {
    const header = view.getUint32(offset, true);
    offset += 4;

    const tagId = header & 0x3ff;
    let size = (header >>> 20) & 0xfff;

    if (size === 0xfff) {
      if (offset + 4 > raw.byteLength) break;
      size = view.getUint32(offset, true);
      offset += 4;
    }

    if (offset + size > raw.byteLength) break;

    if (tagId === HWPTAG_PARA_TEXT && size >= 2) {
      let text = '';
      for (let i = 0; i + 1 < size; i += 2) {
        const code = view.getUint16(offset + i, true);
        // HWP5 control characters (0..31) occupy either 1 or 8 WCHARs depending on type
        if (code < 32) {
          if (code === 10 || code === 13) {
            text += '\n';
          } else if (code === 9) {
            text += '\t';
          } else if (code >= 1 && code <= 23 && code !== 10 && code !== 13 && code !== 9) {
            // Extended inline/control objects consume 7 additional WCHARs (14 bytes)
            i += 14;
          }
          continue;
        }
        text += String.fromCharCode(code);
      }

      const cleaned = text.replace(/\u0000/g, '').trim();
      if (cleaned.length > 0) {
        paragraphs.push(cleaned);
      }
    }

    offset += size;
  }

  return paragraphs;
}

function parseHwpxXmlParagraphs(xmlText: string): HwpBlock[] {
  const blocks: HwpBlock[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  const pNodes = Array.from(doc.getElementsByTagName('*')).filter(
    (el) => el.localName === 'p'
  );

  for (const p of pNodes) {
    const tNodes = Array.from(p.getElementsByTagName('*')).filter(
      (el) => el.localName === 't'
    );
    const text = tNodes.map((t) => t.textContent ?? '').join('').trim();
    if (!text) continue;

    blocks.push({
      id: uid('blk'),
      type: blocks.length === 0 ? 'heading' : 'paragraph',
      text,
      align: 'left',
    });
  }

  return blocks;
}

/**
 * Parse either .hwpx (ZIP+XML) or .hwp (OLE2/CFB + zlib BodyText) into HwpDocumentData.
 */
export async function parseHwpBuffer(
  bytes: Uint8Array,
  fileName: string
): Promise<HwpDocumentData> {
  const title = fileName.replace(/\.(hwpx|hwp)$/i, '');
  const isHwpx = fileName.toLowerCase().endsWith('.hwpx');

  if (isHwpx) {
    const zip = await JSZip.loadAsync(bytes);
    const sectionKeys = Object.keys(zip.files)
      .filter((k) => /^Contents\/section\d+\.xml$/i.test(k))
      .sort();

    const allBlocks: HwpBlock[] = [];
    for (const key of sectionKeys) {
      const xml = await zip.files[key].async('string');
      allBlocks.push(...parseHwpxXmlParagraphs(xml));
    }

    if (allBlocks.length === 0) {
      allBlocks.push({ id: uid('blk'), type: 'paragraph', text: '' });
    }

    return {
      format: 'hwpx',
      title,
      blocks: allBlocks,
    };
  }

  // HWP5 binary (OLE2/CFB)
  const cfbData = CFB.read(bytes, { type: 'array' });
  let isCompressed = true;
  const headerEntry = CFB.find(cfbData, '/FileHeader');
  if (headerEntry && headerEntry.content && headerEntry.content.length >= 40) {
    const flags = headerEntry.content[36] | (headerEntry.content[37] << 8);
    isCompressed = (flags & 0x01) === 0x01;
  }

  const sectionEntries = cfbData.FullPaths.filter((p) =>
    /\/BodyText\/Section\d+$/i.test(p)
  ).sort();

  const paragraphs: string[] = [];
  for (const path of sectionEntries) {
    const entry = CFB.find(cfbData, path);
    if (!entry || !entry.content) continue;
    const rawContent = new Uint8Array(entry.content);
    let inflated = rawContent;
    if (isCompressed) {
      try {
        inflated = pako.inflateRaw(rawContent);
      } catch {
        try {
          inflated = pako.inflate(rawContent);
        } catch {
          inflated = rawContent;
        }
      }
    }
    paragraphs.push(...decodeHwp5SectionRecords(inflated));
  }

  const blocks: HwpBlock[] =
    paragraphs.length > 0
      ? paragraphs.map((text, idx) => ({
          id: uid('blk'),
          type: idx === 0 ? 'heading' : 'paragraph',
          text,
          align: 'left',
        }))
      : [{ id: uid('blk'), type: 'paragraph', text: '' }];

  return {
    format: 'hwp',
    title,
    blocks,
    rawNotice: 'HWP5',
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Export HwpDocumentData as a valid OWPML/HWPX (.hwpx) ZIP archive.
 */
export async function exportHwpxBuffer(doc: HwpDocumentData): Promise<Uint8Array> {
  const zip = new JSZip();

  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/hwp+zip"/>
  <manifest:file-entry manifest:full-path="Contents/header.xml" manifest:media-type="application/xml"/>
  <manifest:file-entry manifest:full-path="Contents/section0.xml" manifest:media-type="application/xml"/>
</manifest:manifest>`
  );

  zip.file(
    'Contents/header.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="1.4">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
</hh:head>`
  );

  const paragraphXml = doc.blocks
    .map((block) => {
      if (block.type === 'table' && block.rows) {
        const text = block.rows.map((r) => r.join(' | ')).join('\n');
        return `  <hp:p><hp:run><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;
      }
      return `  <hp:p><hp:run><hp:t>${escapeXml(block.text)}</hp:t></hp:run></hp:p>`;
    })
    .join('\n');

  zip.file(
    'Contents/section0.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
${paragraphXml}
</hs:sec>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

export function exportHwpAsMarkdown(doc: HwpDocumentData): string {
  const lines: string[] = [`# ${doc.title}`, ''];
  for (const block of doc.blocks) {
    if (block.type === 'heading') {
      lines.push(`## ${block.text}`, '');
    } else if (block.type === 'quote') {
      lines.push(`> ${block.text}`, '');
    } else if (block.type === 'image' && block.imageDataUrl) {
      lines.push(`![${block.text || 'image'}](${block.imageDataUrl})`, '');
    } else if (block.type === 'table' && block.rows && block.rows.length > 0) {
      const header = block.rows[0];
      lines.push(`| ${header.join(' | ')} |`);
      lines.push(`| ${header.map(() => '---').join(' | ')} |`);
      for (const row of block.rows.slice(1)) {
        lines.push(`| ${row.join(' | ')} |`);
      }
      lines.push('');
    } else {
      lines.push(block.text, '');
    }
  }
  return lines.join('\n');
}

export function createDefaultHwpDocument(title = '새 한글 문서'): HwpDocumentData {
  return {
    format: 'hwpx',
    title,
    blocks: [
      { id: uid('blk'), type: 'heading', text: title, align: 'left' },
      {
        id: uid('blk'),
        type: 'paragraph',
        text: 'OmniEditer 한글(HWP/HWPX) 편집기에서 자유롭게 문단과 표를 작성하세요.',
        align: 'left',
      },
    ],
  };
}
