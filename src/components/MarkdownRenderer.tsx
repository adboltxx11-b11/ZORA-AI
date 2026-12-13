import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy, Play } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onOpenCode?: (code: string, language: string) => void;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, onOpenCode }) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopyCode = async (codeText: string) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedCode(codeText);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div dir="auto" className="zora-prose text-inherit leading-relaxed break-words space-y-2.5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p({ children }) {
            return <p dir="auto">{children}</p>;
          },
          li({ children }) {
            return <li dir="auto">{children}</li>;
          },
          h1({ children }) {
            return <h1 dir="auto">{children}</h1>;
          },
          h2({ children }) {
            return <h2 dir="auto">{children}</h2>;
          },
          h3({ children }) {
            return <h3 dir="auto">{children}</h3>;
          },
          ul({ children }) {
            return <ul dir="auto">{children}</ul>;
          },
          ol({ children }) {
            return <ol dir="auto">{children}</ol>;
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
              >
                {children}
              </a>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const rawCode = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || rawCode.includes('\n');

            if (!isBlock) {
              return (
                <code
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800/90 text-sky-700 dark:text-sky-300 text-[0.88em] font-mono"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const lang = (match?.[1] || 'text').toLowerCase();
            const isCopied = copiedCode === rawCode;

            return (
              <div dir="ltr" className="my-3 rounded-xl overflow-hidden border border-slate-300/60 dark:border-slate-700/70 bg-slate-950 text-slate-100">
                <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900/95 border-b border-slate-800 text-xs text-slate-400">
                  <span className="font-mono uppercase tracking-wide text-slate-300">{lang}</span>
                  <div className="flex items-center gap-2">
                    {onOpenCode && (
                      <button
                        type="button"
                        onClick={() => onOpenCode(rawCode, lang)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-800 text-sky-400 transition-colors"
                      >
                        <Play className="w-3 h-3" />
                        <span>Sandbox</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyCode(rawCode)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-800 text-slate-300 transition-colors"
                    >
                      {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
                <pre dir="ltr" className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono text-left [direction:ltr] [unicode-bidi:isolate]">
                  <code dir="ltr" className={`block text-left [direction:ltr] ${className || ''}`} {...props}>
                    {rawCode}
                  </code>
                </pre>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
