import React, { useState } from 'react';
import {
  Brain,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CitationItem, CodeArtifact, MemoryItem } from '../types/zora';

interface PreviewPanelProps {
  open: boolean;
  onClose: () => void;
  codeArtifacts: CodeArtifact[];
  generatedImages: string[];
  citations: CitationItem[];
  summaryPoints: string[];
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onAddMemory: (title: string, content: string) => void;
  onDeleteMemory: (id: string) => void;
}

const DEFAULT_GALLERY_IMAGES = [
  '/src/assets/images/preview_nebula_art_1797173435876.jpg',
  '/src/assets/images/preview_coastal_architecture_1797173438630.jpg',
  '/src/assets/images/preview_alpine_twilight_1797173436651.jpg',
];

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  open,
  onClose,
  codeArtifacts,
  generatedImages,
  citations,
  summaryPoints,
  memories,
  memoryEnabled,
  onAddMemory,
  onDeleteMemory,
}) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [addingMem, setAddingMem] = useState(false);
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  if (!open) return null;

  const imagesToShow = Array.from(new Set([...generatedImages, ...DEFAULT_GALLERY_IMAGES])).slice(0, 3);

  const handleCopy = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // Ignore
    }
  };

  const handleSaveMem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    onAddMemory(memTitle.trim(), memContent.trim());
    setMemTitle('');
    setMemContent('');
    setAddingMem(false);
  };

  return (
    <>
      <aside
        aria-label="Live Preview Drawer"
        className="fixed inset-0 z-40 lg:static lg:z-auto w-full lg:w-[320px] xl:w-[340px] shrink-0 border-s border-slate-200 dark:border-slate-800/80 bg-slate-50/95 dark:bg-[#0B101E]/95 backdrop-blur-xl flex flex-col h-full overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-display">Preview</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Preview"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {/* 1. Code & Syntax preview */}
          <section className="rounded-xl p-3 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Code &amp; Syntax preview</span>
              </div>
            </div>

            {codeArtifacts.length > 0 ? (
              <div className="space-y-2">
                {codeArtifacts.slice(0, 2).map((art, i) => (
                  <div
                    key={`${art.language}-${i}`}
                    className="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-900 text-[11px] text-slate-400">
                      <span className="font-mono uppercase">{art.language}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(art.code, i)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                      >
                        {copiedIdx === i ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedIdx === i ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <pre dir="ltr" className="p-2.5 text-[11px] text-sky-100 font-mono text-left overflow-x-auto max-h-28 leading-relaxed">
                      <code dir="ltr" className="block text-left">{art.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Code blocks from your chat appear here for one-click copy.
              </p>
            )}
          </section>

          {/* 2. Image Generation preview */}
          <section className="rounded-xl p-3 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                <span>Image Generation preview</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {imagesToShow.map((src, idx) => (
                <button
                  key={`${src.slice(0, 40)}-${idx}`}
                  type="button"
                  onClick={() => setLightboxImg(src)}
                  className="group relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700/70 bg-slate-900"
                >
                  <img
                    src={src}
                    alt={`Preview visual ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                </button>
              ))}
            </div>
          </section>

          {/* 3. Quick Summary cards */}
          <section className="rounded-xl p-3 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>Quick Summary cards</span>
            </div>
            {summaryPoints.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {summaryPoints.slice(0, 3).map((pt, i) => (
                  <li key={i} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900/70 leading-snug">
                    {pt}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Key takeaways and search sources from assistant replies are distilled here.
              </p>
            )}

            {citations.length > 0 && (
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Grounded Sources</p>
                {citations.slice(0, 4).map((c) => (
                  <a
                    key={c.uri}
                    href={c.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 text-xs text-sky-500 hover:text-sky-400 truncate"
                  >
                    <span className="truncate">{c.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* 4. Context memory */}
          <section className="rounded-xl p-3 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                <Brain className="w-3.5 h-3.5 text-purple-400" />
                <span>Context memory</span>
              </div>
              <button
                type="button"
                onClick={() => setAddingMem((v) => !v)}
                aria-label="Add Memory"
                className="p-1 rounded-md text-slate-400 hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {!memoryEnabled && (
              <p className="text-[11px] text-amber-500">Memory is paused in Settings.</p>
            )}

            {addingMem && (
              <form onSubmit={handleSaveMem} className="space-y-2 p-2 rounded-lg bg-slate-100 dark:bg-slate-900">
                <input
                  type="text"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Topic (e.g. Preferred Stack)"
                  className="w-full px-2 py-1.5 text-xs rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder="Fact or preference to remember..."
                  className="w-full px-2 py-1.5 text-xs rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="w-full py-1.5 rounded bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400"
                >
                  Save Memory
                </button>
              </form>
            )}

            <div className="space-y-1.5">
              {memories.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No saved context memories yet.
                </p>
              ) : (
                memories.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="group flex items-start justify-between gap-2 p-2 rounded-lg bg-slate-100 dark:bg-slate-900/70 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{m.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{m.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(m.id)}
                      aria-label={`Delete memory ${m.title}`}
                      className="opacity-70 hover:opacity-100 text-slate-400 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </aside>

      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div className="relative max-w-2xl w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <img src={lightboxImg} alt="Full preview" className="w-full rounded-2xl border border-slate-700" />
            <div className="flex justify-end gap-2">
              <a
                href={lightboxImg}
                download="zora-image.png"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
