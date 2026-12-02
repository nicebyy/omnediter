import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  FileDown,
  Heading,
  ImagePlus,
  Pilcrow,
  Plus,
  Quote,
  Table,
  Trash2,
} from 'lucide-react';
import { exportHwpAsMarkdown } from '../core/hwpEngine';
import { translate } from '../locales';
import { useAppStore } from '../storage/appStore';
import { pickImageAsDataUrl } from '../utils/filePicker';
import type { HwpBlock, HwpDocumentData, OpenDocument } from '../types/document';

interface HwpViewProps {
  doc: OpenDocument;
}

export const HwpView: React.FC<HwpViewProps> = ({ doc }) => {
  const { settings, updateHwpData, openFromBytes } = useAppStore();
  const lang = settings.language;

  const hwpData: HwpDocumentData = doc.hwpData ?? {
    format: 'hwpx',
    title: doc.name,
    blocks: [],
  };

  const updateTitle = (title: string) => {
    updateHwpData(doc.id, { ...hwpData, title });
  };

  const updateBlock = (blockId: string, patch: Partial<HwpBlock>) => {
    updateHwpData(doc.id, {
      ...hwpData,
      blocks: hwpData.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    });
  };

  const addBlock = (type: HwpBlock['type']) => {
    const newBlock: HwpBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      text: type === 'heading' ? '새 소제목' : type === 'quote' ? '인용구 내용' : '',
      align: 'left',
      ...(type === 'table'
        ? {
            rows: [
              ['항목 1', '항목 2', '비고'],
              ['내용 A', '내용 B', '-'],
            ],
          }
        : {}),
    };
    updateHwpData(doc.id, { ...hwpData, blocks: [...hwpData.blocks, newBlock] });
  };

  const deleteBlock = (blockId: string) => {
    updateHwpData(doc.id, {
      ...hwpData,
      blocks: hwpData.blocks.filter((b) => b.id !== blockId),
    });
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= hwpData.blocks.length) return;
    const copy = [...hwpData.blocks];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateHwpData(doc.id, { ...hwpData, blocks: copy });
  };

  const handleExportMd = async () => {
    const md = exportHwpAsMarkdown(hwpData);
    await openFromBytes(`${hwpData.title || 'document'}.md`, null, undefined, md);
  };

  return (
    <div className="flex h-full flex-col bg-[#05070e]">
      {/* HWP Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#00ff9d]/25 bg-[#0a0f1d]/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-[#00ff9d]/40 bg-[#00ff9d]/10 px-2 py-0.5 font-mono text-[11px] font-bold text-[#00ff9d]">
            {hwpData.format.toUpperCase()}
          </span>
          <button
            onClick={() => addBlock('heading')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-200 hover:border-[#00ff9d]/50 hover:text-[#00ff9d]"
          >
            <Heading className="h-3.5 w-3.5" />
            {translate(lang, 'hwp.addHeading')}
          </button>
          <button
            onClick={() => addBlock('paragraph')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-200 hover:border-[#00f3ff]/50 hover:text-[#00f3ff]"
          >
            <Pilcrow className="h-3.5 w-3.5" />
            {translate(lang, 'hwp.addParagraph')}
          </button>
          <button
            onClick={() => addBlock('table')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-200 hover:border-[#ffb800]/50 hover:text-[#ffb800]"
          >
            <Table className="h-3.5 w-3.5" />
            {translate(lang, 'hwp.addTable')}
          </button>
          <button
            onClick={() => addBlock('quote')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-200 hover:border-[#ff007f]/50 hover:text-[#ff007f]"
          >
            <Quote className="h-3.5 w-3.5" />
            {translate(lang, 'hwp.addQuote')}
          </button>
          <button
            onClick={async () => {
              const img = await pickImageAsDataUrl();
              if (!img) return;
              const newBlock: HwpBlock = {
                id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'image',
                text: img.name,
                imageDataUrl: img.dataUrl,
                align: 'center',
              };
              updateHwpData(doc.id, { ...hwpData, blocks: [...hwpData.blocks, newBlock] });
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#05070e] px-2.5 py-1 text-xs text-slate-200 hover:border-[#00ff9d]/50 hover:text-[#00ff9d]"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            이미지 삽입
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void handleExportMd()}
            className="inline-flex items-center gap-1 rounded-md border border-[#00f3ff]/40 bg-[#00f3ff]/10 px-2.5 py-1 text-xs text-[#00f3ff] hover:bg-[#00f3ff]/20"
          >
            <FileDown className="h-3.5 w-3.5" />
            {translate(lang, 'hwp.exportMd')}
          </button>
        </div>
      </div>

      {/* HWP5 Notice Banner */}
      {hwpData.rawNotice === 'HWP5' && (
        <div className="no-print border-b border-[#ffb800]/30 bg-[#ffb800]/10 px-4 py-1.5 font-mono text-xs text-[#ffb800]">
          {translate(lang, 'hwp.hwp5Notice')}
        </div>
      )}

      {/* A4 Page Workspace */}
      <div className="print-area flex-1 overflow-y-auto bg-[#05070e] p-6 sm:p-10">
        <div className="mx-auto min-h-[820px] max-w-3xl rounded-xl border border-[#00ff9d]/25 bg-[#0a0f1d] p-8 shadow-[0_0_30px_rgba(0,255,157,0.06)]">
          <input
            value={hwpData.title}
            onChange={(e) => updateTitle(e.target.value)}
            placeholder={translate(lang, 'hwp.titlePlaceholder')}
            className="mb-6 w-full border-b border-[#00ff9d]/30 bg-transparent pb-3 text-2xl font-bold text-white outline-none focus:border-[#00ff9d]"
          />

          <div className="space-y-4">
            {hwpData.blocks.map((block, idx) => (
              <div
                key={block.id}
                className="group relative rounded-lg border border-slate-800/80 bg-[#070b14] p-3 transition hover:border-[#00ff9d]/40"
              >
                {/* Block Controls */}
                <div className="no-print mb-2 flex items-center justify-between opacity-70 group-hover:opacity-100">
                  <span className="font-mono text-[10px] uppercase text-[#00ff9d]">
                    {block.type}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateBlock(block.id, { align: 'left' })}
                      className="rounded p-1 text-slate-400 hover:text-white"
                    >
                      <AlignLeft className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => updateBlock(block.id, { align: 'center' })}
                      className="rounded p-1 text-slate-400 hover:text-white"
                    >
                      <AlignCenter className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => updateBlock(block.id, { align: 'right' })}
                      className="rounded p-1 text-slate-400 hover:text-white"
                    >
                      <AlignRight className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => moveBlock(idx, -1)}
                      className="rounded p-1 text-slate-400 hover:text-[#00f3ff]"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => moveBlock(idx, 1)}
                      className="rounded p-1 text-slate-400 hover:text-[#00f3ff]"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => deleteBlock(block.id)}
                      className="rounded p-1 text-slate-400 hover:text-[#ff007f]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {block.type === 'image' && block.imageDataUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={block.imageDataUrl}
                      alt={block.text}
                      className="max-h-72 rounded border border-slate-700 object-contain"
                    />
                  </div>
                ) : block.type === 'table' && block.rows ? (
                  <div className="space-y-2 overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="border border-[#00ff9d]/25 p-1"
                              >
                                <input
                                  value={cell}
                                  onChange={(e) => {
                                    const nextRows = block.rows!.map((r, ri) =>
                                      ri === rIdx
                                        ? r.map((c, ci) =>
                                            ci === cIdx ? e.target.value : c
                                          )
                                        : r
                                    );
                                    updateBlock(block.id, { rows: nextRows });
                                  }}
                                  className="w-full bg-transparent px-1.5 py-1 text-slate-200 outline-none"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <button
                      onClick={() => {
                        const cols = block.rows?.[0]?.length ?? 3;
                        updateBlock(block.id, {
                          rows: [...block.rows!, Array(cols).fill('')],
                        });
                      }}
                      className="no-print inline-flex items-center gap-1 text-[11px] text-[#00ff9d] hover:underline"
                    >
                      <Plus className="h-3 w-3" /> 행 추가
                    </button>
                  </div>
                ) : (
                  <textarea
                    value={block.text}
                    onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                    placeholder={translate(lang, 'hwp.blockPlaceholder')}
                    rows={block.type === 'heading' ? 1 : 3}
                    style={{ textAlign: block.align ?? 'left' }}
                    className={`w-full resize-y bg-transparent outline-none ${
                      block.type === 'heading'
                        ? 'text-lg font-bold text-[#00f3ff]'
                        : block.type === 'quote'
                        ? 'border-l-2 border-[#ff007f] pl-3 italic text-slate-300'
                        : 'text-sm leading-relaxed text-slate-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
