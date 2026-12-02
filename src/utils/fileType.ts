import type { DocumentKind } from '../types/document';

export function detectDocumentKind(fileName: string): DocumentKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.hwp') || lower.endsWith('.hwpx')) return 'hwp';
  if (lower.endsWith('.pptx')) return 'pptx';
  return 'markdown';
}

export function isSupportedFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith('.md') ||
    lower.endsWith('.markdown') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.pdf') ||
    lower.endsWith('.hwp') ||
    lower.endsWith('.hwpx') ||
    lower.endsWith('.pptx')
  );
}

export function getKindBadge(kind: DocumentKind): { label: string; colorClass: string } {
  switch (kind) {
    case 'markdown':
      return { label: 'MD', colorClass: 'text-[#00f3ff] border-[#00f3ff]/40 bg-[#00f3ff]/10' };
    case 'pdf':
      return { label: 'PDF', colorClass: 'text-[#ff007f] border-[#ff007f]/40 bg-[#ff007f]/10' };
    case 'hwp':
      return { label: 'HWP', colorClass: 'text-[#00ff9d] border-[#00ff9d]/40 bg-[#00ff9d]/10' };
    case 'pptx':
      return { label: 'PPTX', colorClass: 'text-[#ffb800] border-[#ffb800]/40 bg-[#ffb800]/10' };
  }
}
