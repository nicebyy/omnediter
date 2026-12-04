import React, { useRef, useState } from 'react';
import {
  Copy,
  ImagePlus,
  Move,
  Plus,
  Square,
  Trash2,
  Type,
  Heading1,
} from 'lucide-react';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { pickImageAsDataUrl } from '../utils/filePicker';
import type { OpenDocument, PptDocumentData, PptElement, PptSlide } from '../types/document';

interface PptViewProps {
  doc: OpenDocument;
}

const SLIDE_THEMES = [
  { label: 'Netrunner', bg: '#0a0f1d' },
  { label: 'Void Black', bg: '#05070e' },
  { label: 'Cyber Purple', bg: '#150a24' },
  { label: 'Matrix Dark', bg: '#061a14' },
];

export const PptView: React.FC<PptViewProps> = ({ doc }) => {
  const { settings, updatePptData } = useAppStore();
  const lang = settings.language;

  const pptData: PptDocumentData = doc.pptData ?? {
    title: doc.name,
    slides: [],
  };

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const slideStageRef = useRef<HTMLDivElement | null>(null);

  const slides = pptData.slides;
  const activeSlide = slides[activeSlideIdx] ?? slides[0];

  const updateSlides = (nextSlides: PptSlide[]) => {
    updatePptData(doc.id, { ...pptData, slides: nextSlides });
  };

  const addSlide = () => {
    const newSlide: PptSlide = {
      id: `slide-${Date.now()}`,
      index: slides.length,
      background: '#0a0f1d',
      notes: '',
      elements: [
        {
          id: `el-${Date.now()}-t`,
          kind: 'title',
          text: `슬라이드 ${slides.length + 1}`,
          x: 8,
          y: 12,
          w: 84,
          h: 16,
          color: '#00f3ff',
          fontSize: 28,
          bold: true,
        },
        {
          id: `el-${Date.now()}-b`,
          kind: 'body',
          text: '여기에 슬라이드 본문을 입력하세요.',
          x: 8,
          y: 34,
          w: 84,
          h: 35,
          color: '#e2e8f0',
          fontSize: 18,
        },
      ],
    };
    updateSlides([...slides, newSlide]);
    setActiveSlideIdx(slides.length);
  };

  const duplicateSlide = () => {
    if (!activeSlide) return;
    const cloned: PptSlide = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
      index: slides.length,
      elements: activeSlide.elements.map((el) => ({
        ...el,
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
    };
    const copy = [...slides];
    copy.splice(activeSlideIdx + 1, 0, cloned);
    updateSlides(copy);
    setActiveSlideIdx(activeSlideIdx + 1);
  };

  const deleteSlide = () => {
    if (slides.length <= 1 || !activeSlide) return;
    const copy = slides.filter((_, idx) => idx !== activeSlideIdx);
    updateSlides(copy);
    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
  };

  const addElement = (kind: PptElement['kind']) => {
    if (!activeSlide) return;
    const newEl: PptElement = {
      id: `el-${Date.now()}`,
      kind,
      text:
        kind === 'title'
          ? '새 제목'
          : kind === 'shape'
          ? 'CYBER CALLOUT'
          : '새 텍스트 블록',
      x: 12,
      y: kind === 'title' ? 14 : kind === 'shape' ? 68 : 40,
      w: kind === 'shape' ? 40 : 76,
      h: kind === 'shape' ? 16 : 20,
      color: kind === 'title' ? '#00f3ff' : kind === 'shape' ? '#00ff9d' : '#f1f5f9',
      fontSize: kind === 'title' ? 26 : 16,
      bold: kind !== 'body',
    };
    updateSlides(
      slides.map((s, idx) =>
        idx === activeSlideIdx ? { ...s, elements: [...s.elements, newEl] } : s
      )
    );
    setSelectedElId(newEl.id);
  };

  const updateElement = (elId: string, patch: Partial<PptElement>) => {
    if (!activeSlide) return;
    updateSlides(
      slides.map((s, idx) =>
        idx === activeSlideIdx
          ? {
              ...s,
              elements: s.elements.map((el) =>
                el.id === elId ? { ...el, ...patch } : el
              ),
            }
          : s
      )
    );
  };

  const deleteElement = (elId: string) => {
    if (!activeSlide) return;
    updateSlides(
      slides.map((s, idx) =>
        idx === activeSlideIdx
          ? { ...s, elements: s.elements.filter((el) => el.id !== elId) }
          : s
      )
    );
    if (selectedElId === elId) setSelectedElId(null);
  };

  const startElementDrag = (
    e: React.PointerEvent,
    el: PptElement,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedElId(el.id);
    const stage = slideStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h };

    const onMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startY) / rect.height) * 100;
      if (mode === 'move') {
        updateElement(el.id, {
          x: Math.round(Math.max(0, Math.min(100 - orig.w, orig.x + dxPct))),
          y: Math.round(Math.max(0, Math.min(100 - orig.h, orig.y + dyPct))),
        });
      } else {
        updateElement(el.id, {
          w: Math.round(Math.max(8, Math.min(100 - orig.x, orig.w + dxPct))),
          h: Math.round(Math.max(6, Math.min(100 - orig.y, orig.h + dyPct))),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedEl =
    activeSlide?.elements.find((e) => e.id === selectedElId) ?? null;

  return (
    <div className="flex h-full flex-col bg-[#05070e]">
      {/* PPT Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#ffb800]/25 bg-[#0a0f1d]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={addSlide}
            className="inline-flex items-center gap-1 rounded-md border border-[#ffb800]/50 bg-[#ffb800]/15 px-2.5 py-1 text-xs font-semibold text-[#ffb800] hover:bg-[#ffb800]/25"
          >
            <Plus className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.addSlide')}
          </button>
          <button
            onClick={duplicateSlide}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-300 hover:border-[#00f3ff]/50"
          >
            <Copy className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.duplicateSlide')}
          </button>
          <button
            onClick={deleteSlide}
            disabled={slides.length <= 1}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-300 hover:border-[#ff007f]/50 hover:text-[#ff007f] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.deleteSlide')}
          </button>

          <div className="mx-1 h-4 w-px bg-slate-800" />

          <button
            onClick={() => addElement('title')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-[#00f3ff] hover:border-[#00f3ff]/50"
          >
            <Heading1 className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.addTitleBox')}
          </button>
          <button
            onClick={() => addElement('body')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-slate-200 hover:border-slate-500"
          >
            <Type className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.addBodyBox')}
          </button>
          <button
            onClick={() => addElement('shape')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-[#00ff9d] hover:border-[#00ff9d]/50"
          >
            <Square className="h-3.5 w-3.5" />
            {translate(lang, 'ppt.addShapeBox')}
          </button>
          <button
            onClick={async () => {
              if (!activeSlide) return;
              const img = await pickImageAsDataUrl();
              if (!img) return;
              const newEl: PptElement = {
                id: `el-${Date.now()}`,
                kind: 'image',
                text: img.name,
                imageDataUrl: img.dataUrl,
                x: 20,
                y: 25,
                w: 40,
                h: 45,
                color: '#00f3ff',
                fontSize: 16,
              };
              updateSlides(
                slides.map((s, idx) =>
                  idx === activeSlideIdx
                    ? { ...s, elements: [...s.elements, newEl] }
                    : s
                )
              );
              setSelectedElId(newEl.id);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2 py-1 text-xs text-[#00f3ff] hover:border-[#00f3ff]/50"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            이미지
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {SLIDE_THEMES.map((t) => (
              <button
                key={t.bg}
                title={t.label}
                onClick={() => {
                  if (!activeSlide) return;
                  updateSlides(
                    slides.map((s, idx) =>
                      idx === activeSlideIdx ? { ...s, background: t.bg } : s
                    )
                  );
                }}
                style={{ backgroundColor: t.bg }}
                className={`h-5 w-5 rounded-full border ${
                  activeSlide?.background === t.bg
                    ? 'border-[#00f3ff] scale-110'
                    : 'border-slate-600'
                }`}
              />
            ))}
          </div>

        </div>
      </div>

      {/* Main Slide Workspace */}
      <div className="flex min-h-0 flex-1">
        {/* Left Slide Sorter */}
        <div className="no-print w-48 shrink-0 space-y-2 overflow-y-auto border-r border-slate-800 bg-[#070b14] p-3">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              onClick={() => {
                setActiveSlideIdx(idx);
                setSelectedElId(null);
              }}
              className={`w-full rounded-xl border p-2 text-left transition ${
                idx === activeSlideIdx
                  ? 'border-[#ffb800] bg-[#ffb800]/10 shadow-[0_0_12px_rgba(255,184,0,0.2)]'
                  : 'border-slate-800 bg-[#0a0f1d] hover:border-slate-700'
              }`}
            >
              <div
                style={{ backgroundColor: slide.background }}
                className="aspect-video w-full overflow-hidden rounded border border-slate-700 p-1.5"
              >
                <div className="truncate text-[9px] font-bold text-[#00f3ff]">
                  {slide.elements[0]?.text ?? `Slide ${idx + 1}`}
                </div>
                <div className="mt-1 truncate text-[8px] text-slate-400">
                  {slide.elements[1]?.text ?? ''}
                </div>
              </div>
              <div className="mt-1 font-mono text-[10px] text-slate-400">
                {translate(lang, 'ppt.slideLabel', { num: idx + 1 })}
              </div>
            </button>
          ))}
        </div>

        {/* Center Canvas + Speaker Notes */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="print-area flex flex-1 items-center justify-center overflow-auto p-6">
            {activeSlide && (
              <div
                ref={slideStageRef}
                onClick={() => setSelectedElId(null)}
                style={{ backgroundColor: activeSlide.background }}
                className="relative aspect-video w-full max-w-4xl rounded-xl border border-[#00f3ff]/35 shadow-[0_0_40px_rgba(0,0,0,0.65)]"
              >
                {activeSlide.elements.map((el) => {
                  const isSel = el.id === selectedElId;
                  return (
                    <div
                      key={el.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedElId(el.id);
                      }}
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${el.w}%`,
                        height: `${el.h}%`,
                      }}
                      className={`group absolute rounded-lg p-2 ${
                        el.kind === 'shape'
                          ? 'border border-[#00f3ff]/60 bg-[#111a2e]/90'
                          : ''
                      } ${
                        isSel
                          ? 'ring-2 ring-[#ff007f] bg-white/5'
                          : 'hover:ring-1 hover:ring-[#00f3ff]/40'
                      }`}
                    >
                      {el.kind === 'image' && el.imageDataUrl ? (
                        <img
                          src={el.imageDataUrl}
                          alt={el.text}
                          draggable={false}
                          onPointerDown={(e) => startElementDrag(e, el, 'move')}
                          className="h-full w-full cursor-move object-contain select-none"
                        />
                      ) : (
                        <textarea
                          value={el.text}
                          onChange={(e) =>
                            updateElement(el.id, { text: e.target.value })
                          }
                          style={{
                            color: el.color,
                            fontSize: `${el.fontSize}px`,
                            fontWeight: el.bold ? 700 : 400,
                          }}
                          className="h-full w-full resize-none bg-transparent outline-none"
                        />
                      )}
                      {isSel && (
                        <>
                          <button
                            type="button"
                            onPointerDown={(e) => startElementDrag(e, el, 'move')}
                            className="no-print absolute -top-3 -left-3 flex h-5 w-5 cursor-move items-center justify-center rounded-full border border-[#00f3ff]/70 bg-[#0a0f1d] text-[#00f3ff] shadow"
                          >
                            <Move className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteElement(el.id);
                            }}
                            className="no-print absolute -top-2.5 -right-2.5 rounded-full bg-[#ff007f] p-1 text-white shadow"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <div
                            onPointerDown={(e) => startElementDrag(e, el, 'resize')}
                            className="no-print absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-white bg-[#ff007f] shadow"
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Element Inspector & Speaker Notes */}
          <div className="no-print border-t border-slate-800 bg-[#0a0f1d] px-6 py-3">
            {selectedEl && (
              <div className="mb-2 flex flex-wrap items-center gap-2.5 text-xs text-slate-300 font-mono">
                <span>FONT:</span>
                <input
                  type="number"
                  min={10}
                  max={64}
                  value={selectedEl.fontSize}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      fontSize: Number(e.target.value) || 16,
                    })
                  }
                  className="w-14 rounded border border-slate-700 bg-[#05070e] px-2 py-0.5 text-white"
                />
                <span>COLOR:</span>
                <input
                  type="color"
                  value={selectedEl.color}
                  onChange={(e) =>
                    updateElement(selectedEl.id, { color: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer bg-transparent"
                />
                <span>X%:</span>
                <input
                  type="number"
                  min={0}
                  max={92}
                  value={Math.round(selectedEl.x)}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      x: Math.max(0, Math.min(92, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-12 rounded border border-slate-700 bg-[#05070e] px-1.5 py-0.5 text-white"
                />
                <span>Y%:</span>
                <input
                  type="number"
                  min={0}
                  max={92}
                  value={Math.round(selectedEl.y)}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      y: Math.max(0, Math.min(92, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-12 rounded border border-slate-700 bg-[#05070e] px-1.5 py-0.5 text-white"
                />
                <span>W%:</span>
                <input
                  type="number"
                  min={8}
                  max={100}
                  value={Math.round(selectedEl.w)}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      w: Math.max(8, Math.min(100, Number(e.target.value) || 20)),
                    })
                  }
                  className="w-12 rounded border border-slate-700 bg-[#05070e] px-1.5 py-0.5 text-white"
                />
                <span>H%:</span>
                <input
                  type="number"
                  min={6}
                  max={100}
                  value={Math.round(selectedEl.h)}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      h: Math.max(6, Math.min(100, Number(e.target.value) || 12)),
                    })
                  }
                  className="w-12 rounded border border-slate-700 bg-[#05070e] px-1.5 py-0.5 text-white"
                />
              </div>
            )}

            {activeSlide && (
              <div>
                <div className="mb-1 font-mono text-[10px] uppercase text-slate-500">
                  {translate(lang, 'ppt.speakerNotes')}
                </div>
                <textarea
                  rows={2}
                  value={activeSlide.notes}
                  onChange={(e) =>
                    updateSlides(
                      slides.map((s, idx) =>
                        idx === activeSlideIdx
                          ? { ...s, notes: e.target.value }
                          : s
                      )
                    )
                  }
                  placeholder={translate(lang, 'ppt.notesPlaceholder')}
                  className="w-full resize-none rounded-lg border border-slate-800 bg-[#05070e] px-3 py-1.5 text-xs text-slate-300 outline-none focus:border-[#ffb800]/50"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
