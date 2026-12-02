import { describe, expect, it } from 'vitest';
import {
  computeMarkdownStats,
  extractToc,
  renderMarkdownHtml,
} from '../src/core/markdown';

describe('Markdown Core Engine', () => {
  it('extracts headings while ignoring fenced code blocks', () => {
    const md = [
      '# Title One',
      'Some text',
      '```bash',
      '# Not a heading',
      '```',
      '## Sub Heading',
      '### Deep Heading',
    ].join('\n');

    const toc = extractToc(md);
    expect(toc).toHaveLength(3);
    expect(toc[0]).toMatchObject({ level: 1, text: 'Title One', line: 1 });
    expect(toc[1]).toMatchObject({ level: 2, text: 'Sub Heading', line: 6 });
    expect(toc[2]).toMatchObject({ level: 3, text: 'Deep Heading', line: 7 });
  });

  it('computes word, line, and reading time stats', () => {
    const stats = computeMarkdownStats('Hello world\n두번째 줄 테스트');
    expect(stats.lines).toBe(2);
    expect(stats.words).toBe(5);
    expect(stats.readTimeMinutes).toBe(1);
  });

  it('sanitizes XSS payloads and renders GFM + KaTeX', () => {
    const html = renderMarkdownHtml(
      '# Hello\n\n<script>alert("xss")</script>\n\nInline math $x^2$'
    );
    expect(html).toContain('<h1 id="hello"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('katex');
  });
});
