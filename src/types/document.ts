export type DocumentKind = 'markdown' | 'pdf' | 'hwp' | 'pptx';

export type MarkdownViewMode = 'split' | 'edit' | 'preview';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export type LanguageCode = 'ko' | 'en';

export interface TocItem {
  id: string;
  level: number;
  text: string;
  line: number;
}

export interface PdfAnnotation {
  id: string;
  pageIndex: number;
  type: 'text' | 'stamp' | 'watermark' | 'image' | 'highlight' | 'draw';
  text: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w?: number; // normalized 0..1 (for images & highlights)
  h?: number; // normalized 0..1 (for images & highlights)
  points?: Array<{ x: number; y: number }>; // normalized 0..1 (for freehand draw)
  imageDataUrl?: string; // base64 data URL for PNG/JPEG
  coverBg?: boolean; // opaque cover behind text to replace existing PDF text
  bgColor?: string; // sampled background color (default #ffffff)
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  color: string;
}

export interface PdfPageMeta {
  id: string;
  originalIndex: number;
  rotation: number; // 0 | 90 | 180 | 270
  deleted: boolean;
  width: number;
  height: number;
}

export interface HwpBlock {
  id: string;
  type: 'heading' | 'paragraph' | 'table' | 'quote' | 'image';
  text: string;
  rows?: string[][];
  imageDataUrl?: string;
  align?: 'left' | 'center' | 'right';
}

export interface HwpDocumentData {
  format: 'hwp' | 'hwpx';
  title: string;
  blocks: HwpBlock[];
  rawNotice?: string;
}

export interface PptElement {
  id: string;
  kind: 'title' | 'body' | 'shape' | 'image';
  text: string;
  imageDataUrl?: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  w: number; // percentage 0..100
  h: number; // percentage 0..100
  color: string;
  fontSize: number;
  bold?: boolean;
}

export interface PptSlide {
  id: string;
  index: number;
  background: string;
  notes: string;
  elements: PptElement[];
}

export interface PptDocumentData {
  title: string;
  slides: PptSlide[];
}

export interface RecentFileEntry {
  path: string;
  name: string;
  kind: DocumentKind;
  lastOpenedAt: number;
}

export type ThemeMode = 'cyberpunk' | 'white' | 'dark' | 'chalkboard';

export interface AppSettings {
  language: LanguageCode;
  theme: ThemeMode;
  autosaveEnabled: boolean;
  sidebarOpen: boolean;
  sidebarWidth: number;
  scanlinesEnabled: boolean;
  catEnabled: boolean;
  fontSize: number;
}

export interface OpenDocument {
  id: string;
  name: string;
  path: string | null;
  kind: DocumentKind;
  isDirty: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  // Content payloads by kind
  markdownText?: string;
  pdfBytes?: Uint8Array;
  pdfPages?: PdfPageMeta[];
  pdfAnnotations?: PdfAnnotation[];
  hwpData?: HwpDocumentData;
  pptData?: PptDocumentData;
}
