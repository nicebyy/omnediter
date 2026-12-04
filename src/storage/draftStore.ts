import { APP_CONFIG } from '../constants/config';
import type {
  AppSettings,
  DocumentKind,
  PdfAnnotation,
  PdfPageMeta,
  RecentFileEntry,
} from '../types/document';

export interface PersistedTabEntry {
  id: string;
  name: string;
  path: string | null;
  kind: DocumentKind;
  isDirty: boolean;
}

export interface PersistedSession {
  activeDocId: string | null;
  tabs: PersistedTabEntry[];
}

export interface PersistedPdfDraft {
  pages: PdfPageMeta[];
  annotations: PdfAnnotation[];
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.settings);
    if (!raw) return { ...APP_CONFIG.defaultSettings };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...APP_CONFIG.defaultSettings,
      ...parsed,
    };
  } catch {
    return { ...APP_CONFIG.defaultSettings };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.settings, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function loadRecentFiles(): RecentFileEntry[] {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.recentFiles);
    if (!raw) return [];
    const list = JSON.parse(raw) as RecentFileEntry[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function pushRecentFile(entry: RecentFileEntry): RecentFileEntry[] {
  const current = loadRecentFiles().filter((r) => r.path !== entry.path);
  const updated = [entry, ...current].slice(0, APP_CONFIG.maxRecentFiles);
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.recentFiles, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  return updated;
}

export function removeRecentFile(filePath: string): RecentFileEntry[] {
  const updated = loadRecentFiles().filter((r) => r.path !== filePath);
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.recentFiles, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  return updated;
}

export function saveLocalDraft(docId: string, payload: string): void {
  try {
    localStorage.setItem(`${APP_CONFIG.storageKeys.draftPrefix}${docId}`, payload);
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalDraft(docId: string): string | null {
  try {
    return localStorage.getItem(`${APP_CONFIG.storageKeys.draftPrefix}${docId}`);
  } catch {
    return null;
  }
}

export function clearLocalDraft(docId: string): void {
  try {
    localStorage.removeItem(`${APP_CONFIG.storageKeys.draftPrefix}${docId}`);
  } catch {
    // Ignore
  }
}

export function saveSession(session: PersistedSession): void {
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.session, JSON.stringify(session));
  } catch {
    // Ignore quota errors
  }
}

export function loadSession(): PersistedSession | null {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed || !Array.isArray(parsed.tabs)) return null;
    return parsed;
  } catch {
    return null;
  }
}
