import { marked } from 'marked';
import hljs from 'highlight.js';
import DOMPurify from 'dompurify';
import katex from 'katex';
import type { TocItem } from '../types/document';

export interface MarkdownStats {
  words: number;
  lines: number;
  characters: number;
  readTimeMinutes: number;
}

function slugifyHeading(text: string, seen: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';

  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

/**
 * Extract Markdown headings (H1-H6) while ignoring headings inside fenced code blocks.
 */
export function extractToc(markdown: string): TocItem[] {
  const lines = markdown.split(/\r?\n/);
  const items: TocItem[] = [];
  const seen = new Map<string, number>();
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }

    if (inFence) continue;

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2].replace(/[`*_~[\]]/g, '').trim();
      const id = slugifyHeading(rawText, seen);
      items.push({
        id,
        level,
        text: rawText,
        line: i + 1,
      });
    }
  }

  return items;
}

/**
 * Compute word, line, character counts and estimated reading time.
 */
export function computeMarkdownStats(markdown: string): MarkdownStats {
  const trimmed = markdown.trim();
  const lines = markdown.length === 0 ? 0 : markdown.split(/\r?\n/).length;
  const characters = markdown.length;

  if (!trimmed) {
    return { words: 0, lines, characters: 0, readTimeMinutes: 0 };
  }

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const readTimeMinutes = Math.max(1, Math.ceil(words / 220));

  return {
    words,
    lines,
    characters,
    readTimeMinutes,
  };
}

function renderMathExpressions(input: string): string {
  // Display math $$...$$
  let output = input.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    try {
      return `<div class="omni-math-block">${katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      })}</div>`;
    } catch {
      return `$$${expr}$$`;
    }
  });

  // Inline math $...$
  output = output.replace(/(?<!\\)\$([^\n$]+?)\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
      });
    } catch {
      return `$${expr}$`;
    }
  });

  return output;
}

/**
 * Render Markdown to sanitized HTML with syntax highlighting, KaTeX math, and heading IDs.
 */
export function renderMarkdownHtml(markdown: string): string {
  const seen = new Map<string, number>();

  const renderer = new marked.Renderer();
  renderer.heading = ({ text, depth }) => {
    const plain = text.replace(/<[^>]+>/g, '').trim();
    const id = slugifyHeading(plain, seen);
    return `<h${depth} id="${id}" class="omni-h${depth}">${text}</h${depth}>\n`;
  };

  renderer.code = ({ text, lang }) => {
    const validLang = lang && hljs.getLanguage(lang) ? lang : undefined;
    const highlighted = validLang
      ? hljs.highlight(text, { language: validLang }).value
      : hljs.highlightAuto(text).value;
    const langBadge = validLang ? `<span class="omni-code-lang">${validLang}</span>` : '';
    const copyBtn = `<button type="button" class="omni-code-copy">Copy</button>`;
    return `<div class="omni-code-wrap">${langBadge}${copyBtn}<pre><code class="hljs ${validLang ? `language-${validLang}` : ''}">${highlighted}</code></pre></div>\n`;
  };

  const withMath = renderMathExpressions(markdown);
  const rawHtml = marked.parse(withMath, {
    renderer,
    gfm: true,
    breaks: true,
  }) as string;

  return DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['id', 'class', 'target', 'rel'],
  });
}
