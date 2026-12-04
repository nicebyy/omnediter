import { beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '../src/storage/appStore';

describe('Undo / Redo History', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ documents: [], activeDocId: null });
  });

  it('undoes and redoes HWP text edits', () => {
    useAppStore.getState().createNewHwp();
    const doc = useAppStore.getState().documents[0];
    const initialTitle = doc.hwpData!.title;

    useAppStore.getState().updateHwpData(doc.id, {
      ...doc.hwpData!,
      title: '수정된 제목',
    });

    expect(useAppStore.getState().documents[0].hwpData?.title).toBe('수정된 제목');

    useAppStore.getState().undoActiveDocument();
    expect(useAppStore.getState().documents[0].hwpData?.title).toBe(initialTitle);

    useAppStore.getState().redoActiveDocument();
    expect(useAppStore.getState().documents[0].hwpData?.title).toBe('수정된 제목');
  });

  it('undoes and redoes PDF annotation edits', () => {
    useAppStore.setState({
      documents: [
        {
          id: 'pdf-1',
          name: 'test.pdf',
          path: null,
          kind: 'pdf',
          isDirty: false,
          saveStatus: 'saved',
          lastSavedAt: null,
          pdfBytes: new Uint8Array([1, 2, 3]),
          pdfPages: [
            { id: 'p1', originalIndex: 0, rotation: 0, deleted: false, width: 400, height: 600 },
          ],
          pdfAnnotations: [],
        },
      ],
      activeDocId: 'pdf-1',
    });

    const pages = useAppStore.getState().documents[0].pdfPages!;
    useAppStore.getState().updatePdfState('pdf-1', pages, [
      {
        id: 'txt-1',
        pageIndex: 0,
        type: 'text',
        text: '홍길동',
        x: 0.1,
        y: 0.1,
        fontSize: 14,
        color: '#111827',
      },
    ]);

    expect(useAppStore.getState().documents[0].pdfAnnotations).toHaveLength(1);

    useAppStore.getState().undoActiveDocument();
    expect(useAppStore.getState().documents[0].pdfAnnotations).toHaveLength(0);

    useAppStore.getState().redoActiveDocument();
    expect(useAppStore.getState().documents[0].pdfAnnotations?.[0].text).toBe('홍길동');
  });
});
