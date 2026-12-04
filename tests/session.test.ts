import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadLocalDraft,
  loadSession,
  saveLocalDraft,
  saveSession,
} from '../src/storage/draftStore';
import { useAppStore } from '../src/storage/appStore';

describe('Session & Tab Persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ documents: [], activeDocId: null });
  });

  it('persists and loads session metadata and drafts', () => {
    saveLocalDraft('md-1', '# Saved Content');
    saveSession({
      activeDocId: 'md-1',
      tabs: [
        {
          id: 'md-1',
          name: 'notes.md',
          path: null,
          kind: 'markdown',
          isDirty: true,
        },
      ],
    });

    const loaded = loadSession();
    expect(loaded?.activeDocId).toBe('md-1');
    expect(loaded?.tabs).toHaveLength(1);
    expect(loadLocalDraft('md-1')).toBe('# Saved Content');
  });

  it('restores untitled tabs and active tab on startup', async () => {
    useAppStore.getState().createNewMarkdown();
    const doc = useAppStore.getState().documents[0];
    useAppStore.getState().updateMarkdownText(doc.id, '# Restored Note');

    // Simulate app restart by clearing in-memory store
    useAppStore.setState({ documents: [], activeDocId: null });
    await useAppStore.getState().restoreSession();

    const restored = useAppStore.getState();
    expect(restored.documents).toHaveLength(1);
    expect(restored.activeDocId).toBe(doc.id);
    expect(restored.documents[0].markdownText).toBe('# Restored Note');
  });
});
