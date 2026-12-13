import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Film,
  FolderArchive,
  Globe,
  Image as ImageIcon,
  Languages,
  Loader2,
  Mic,
  Monitor,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AttachmentItem,
  ChatMediaItem,
  ChatMessage,
  CitationItem,
  Conversation,
  UserSettings,
} from '../types/zora';
import type { Translations } from '../i18n/translations';
import {
  containsArabicText,
  extractCodeArtifacts,
  formatFileSize,
  mergeDictationTranscript,
  resolveSpeechLocale,
} from '../utils/zoraLogic';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  conversation: Conversation;
  messages: ChatMessage[];
  settings: UserSettings;
  t: Translations;
  isStreaming: boolean;
  streamingText: string;
  streamingThought: string;
  streamingMedia: ChatMediaItem[];
  activeToolStatus: string | null;
  errorMsg: string | null;
  previewOpen: boolean;
  onTogglePreview: () => void;
  onSendMessage: (opts: {
    text: string;
    attachments: AttachmentItem[];
    thinkingMode: boolean;
    useSearch?: boolean;
    analyzeCode?: boolean;
  }) => Promise<void>;
  onStopStreaming: () => void;
  onRenameConversation: (title: string) => void;
  onTogglePin: (id?: string) => void;
  onExportConversation: (id?: string) => void;
  onMessageFeedback: (msgId: string, fb: 'up' | 'down') => void;
  onRegenerateLast: () => void;
  onSpeakMessage: (text: string, msgId: string) => void;
  speakingMsgId: string | null;
  onOpenVoiceMode: () => void;
}

const ZORA_ORB = '/src/assets/images/zora_orb_logo_1797173435819.jpg';

const fileToBase64 = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

function triggerDownload(filename: string, urlOrBlob: string | Blob) {
  const url = typeof urlOrBlob === 'string' ? urlOrBlob : URL.createObjectURL(urlOrBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  if (typeof urlOrBlob !== 'string') {
    URL.revokeObjectURL(url);
  }
}

const InlineMediaCard: React.FC<{ item: ChatMediaItem; onUsePrompt?: (p: string) => void }> = ({
  item,
  onUsePrompt,
}) => {
  const [siteTab, setSiteTab] = useState<'preview' | 'code'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);

  if (item.status === 'pending') {
    return (
      <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-4 flex items-center gap-3 text-xs text-sky-300">
        <Loader2 className="w-5 h-5 animate-spin shrink-0 text-sky-400" />
        <div className="min-w-0">
          <p className="font-semibold text-white truncate">{item.title || 'Generating...'}</p>
          <p className="text-[11px] text-sky-300/80 truncate">{item.prompt}</p>
        </div>
      </div>
    );
  }

  if (item.status === 'error') {
    return (
      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200 space-y-1">
        <div className="flex items-center gap-2 font-semibold text-rose-300">
          {item.kind === 'video' ? <Film className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
          <span>{item.title || 'Generation notice'}</span>
        </div>
        <p className="text-rose-200/90 leading-relaxed">{item.error}</p>
      </div>
    );
  }

  if (item.kind === 'image' && item.url) {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/70 max-w-md space-y-2 p-2.5">
        <img
          src={item.url}
          alt={item.title || item.prompt}
          className="w-full rounded-lg object-contain max-h-96 bg-black"
        />
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-slate-300 truncate">{item.title}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onUsePrompt && (
              <button
                type="button"
                onClick={() => onUsePrompt(`Make a 6s video animating: ${item.prompt}`)}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 text-[11px] font-medium"
              >
                Animate
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerDownload(`${item.title || 'zora-image'}.png`, item.url!)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 text-[11px] font-semibold hover:bg-sky-400"
            >
              <Download className="w-3 h-3" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (item.kind === 'video' && item.url) {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/70 max-w-lg space-y-2 p-2.5">
        <video
          src={item.url}
          controls
          playsInline
          className="w-full rounded-lg max-h-96 bg-black"
        />
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-slate-300 truncate">{item.title}</span>
          <button
            type="button"
            onClick={() => triggerDownload(`${item.title || 'zora-video'}.mp4`, item.url!)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 text-[11px] font-semibold hover:bg-sky-400"
          >
            <Download className="w-3 h-3" />
            <span>MP4</span>
          </button>
        </div>
      </div>
    );
  }

  if (item.kind === 'website' && item.html) {
    const handleZip = async () => {
      const zip = new JSZip();
      zip.file('index.html', item.html || '');
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(`${(item.title || 'website').replace(/\s+/g, '-').toLowerCase()}.zip`, blob);
    };

    return (
      <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-[#0A0F1D] space-y-2 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs font-semibold text-white truncate">{item.title}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSiteTab('preview')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
                siteTab === 'preview' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Eye className="w-3 h-3" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => setSiteTab('code')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
                siteTab === 'code' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Code2 className="w-3 h-3" />
              HTML
            </button>
            {siteTab === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  aria-label="Desktop preview"
                  className={`p-1 rounded ${viewport === 'desktop' ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400'}`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  aria-label="Mobile preview"
                  className={`p-1 rounded ${viewport === 'mobile' ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400'}`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(item.html || '').catch(() => undefined);
                setCopiedHtml(true);
                setTimeout(() => setCopiedHtml(false), 1500);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-slate-200 text-[11px] hover:bg-slate-700"
            >
              {copiedHtml ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedHtml ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  'index.html',
                  new Blob([item.html || ''], { type: 'text/html;charset=utf-8' }),
                )
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-slate-200 text-[11px] hover:bg-slate-700"
            >
              <Download className="w-3 h-3" />
              <span>HTML</span>
            </button>
            <button
              type="button"
              onClick={() => void handleZip()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-500 text-slate-950 text-[11px] font-semibold hover:bg-sky-400"
            >
              <Download className="w-3 h-3" />
              <span>ZIP</span>
            </button>
          </div>
        </div>

        {siteTab === 'preview' ? (
          <div className="flex justify-center bg-slate-950 rounded-lg p-2 border border-slate-800">
            <iframe
              title={item.title}
              srcDoc={item.html}
              sandbox="allow-scripts"
              className={`bg-white rounded-md border border-slate-700 h-[380px] transition-all ${
                viewport === 'mobile' ? 'w-[360px]' : 'w-full'
              }`}
            />
          </div>
        ) : (
          <pre dir="ltr" className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-left text-sky-100 overflow-x-auto max-h-[380px] leading-relaxed">
            <code dir="ltr" className="block text-left">{item.html}</code>
          </pre>
        )}
      </div>
    );
  }

  if (item.kind === 'program') {
    const projectFiles = [
      ...(item.readme ? [{ path: 'README.md', content: item.readme }] : []),
      ...(item.files || []),
    ];
    const activeFile = projectFiles[selectedFileIdx] || projectFiles[0];

    const handleDownloadProjectZip = async () => {
      const zip = new JSZip();
      for (const f of projectFiles) {
        zip.file(f.path.replace(/^\/+/, ''), f.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(`${(item.title || 'zora-project').replace(/\s+/g, '-').toLowerCase()}.zip`, blob);
    };

    return (
      <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-[#0A0F1D] space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolderArchive className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{item.title}</p>
              {item.summary && <p className="text-[11px] text-slate-400 truncate">{item.summary}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadProjectZip()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download ZIP</span>
          </button>
        </div>

        {projectFiles.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {projectFiles.map((f, idx) => (
                <button
                  key={`${f.path}-${idx}`}
                  type="button"
                  onClick={() => setSelectedFileIdx(idx)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono ${
                    idx === selectedFileIdx
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <FileCode2 className="w-3 h-3" />
                  <span>{f.path}</span>
                </button>
              ))}
            </div>
            {activeFile && (
              <pre dir="ltr" className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-left text-sky-100 overflow-x-auto max-h-64 leading-relaxed">
                <code dir="ltr" className="block text-left">{activeFile.content}</code>
              </pre>
            )}
          </div>
        )}
      </div>
    );
  }

  if (item.kind === 'file') {
    const filename = item.filename || item.title || 'edited-file.txt';
    const content = item.fileContent || '';
    const mimeType = item.mimeType || 'text/plain;charset=utf-8';
    return (
      <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-[#0A0F1D] space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{filename}</p>
              {item.summary && <p className="text-[11px] text-slate-400 truncate">{item.summary}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload(filename, new Blob([content], { type: mimeType }))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
        {content && (
          <pre dir="ltr" className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-left text-slate-200 overflow-x-auto max-h-56 leading-relaxed">
            <code dir="ltr" className="block text-left">{content.slice(0, 6000)}</code>
          </pre>
        )}
      </div>
    );
  }

  return null;
};

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  conversation,
  messages,
  settings,
  t,
  isStreaming,
  streamingText,
  streamingThought,
  streamingMedia,
  activeToolStatus,
  errorMsg,
  previewOpen,
  onTogglePreview,
  onSendMessage,
  onStopStreaming,
  onRenameConversation,
  onTogglePin,
  onExportConversation,
  onMessageFeedback,
  onRegenerateLast,
  onSpeakMessage,
  speakingMsgId,
  onOpenVoiceMode,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [thinkingMode, setThinkingMode] = useState(false);
  const [analyzeCodeMode, setAnalyzeCodeMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(conversation.title);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});

  // Microphone live dictation + live translation (manual Send / Enter only — no auto-send)
  const [isDictating, setIsDictating] = useState(false);
  const [micTranslateActive, setMicTranslateActive] = useState(
    Boolean(settings.micTranslationLang && settings.micTranslationLang !== 'off'),
  );
  const [isTranslatingSpeech, setIsTranslatingSpeech] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Inline code sandbox modal
  const [sandboxState, setSandboxState] = useState<{ code: string; language: string } | null>(null);
  const [sandboxLogs, setSandboxLogs] = useState<string[]>([]);
  const [sandboxHtml, setSandboxHtml] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef(input);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const translateReqIdRef = useRef(0);

  useEffect(() => {
    inputRef.current = input;
  }, [input]);

  useEffect(() => {
    setTitleDraft(conversation.title);
  }, [conversation.id, conversation.title]);

  useEffect(() => {
    setMicTranslateActive(Boolean(settings.micTranslationLang && settings.micTranslationLang !== 'off'));
  }, [settings.micTranslationLang]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, streamingMedia.length]);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.source === 'zora-sandbox') {
        setSandboxLogs((prev) => [...prev, String(event.data.line || '')]);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      recognitionRef.current?.stop();
    };
  }, []);

  const isAr =
    settings.language === 'ar' ||
    (settings.language === 'auto' &&
      typeof navigator !== 'undefined' &&
      navigator.language.toLowerCase().startsWith('ar'));

  const resolvedTranslationTarget =
    settings.micTranslationLang && settings.micTranslationLang !== 'off'
      ? settings.micTranslationLang
      : isAr
        ? 'English'
        : 'Arabic';

  const addFiles = async (files: FileList | File[]) => {
    const next: AttachmentItem[] = [];
    for (const file of Array.from(files).slice(0, 6)) {
      if (file.size > 15 * 1024 * 1024) continue;
      const base64 = await fileToBase64(file);
      const isImage = file.type.startsWith('image/');
      next.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        base64,
        previewUrl: isImage ? `data:${file.type};base64,${base64}` : undefined,
      });
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next].slice(0, 6));
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      await addFiles(files);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      await addFiles(e.dataTransfer.files);
    }
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError('Camera permission denied or unavailable.');
    }
  };

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const base64 = dataUrl.split(',')[1] || '';
    setAttachments((prev) => [
      ...prev,
      {
        id: `cam_${Date.now()}`,
        name: `camera_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
        size: Math.round((base64.length * 3) / 4),
        base64,
        previewUrl: dataUrl,
      },
    ]);
    stopCameraStream();
    setCameraOpen(false);
  };

  const submitCurrent = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text && attachments.length === 0) return;
    const toSendAtts = [...attachments];
    const shouldAnalyzeCode = analyzeCodeMode;
    if (!overrideText) setInput('');
    setAttachments([]);
    setAnalyzeCodeMode(false);
    await onSendMessage({
      text,
      attachments: toSendAtts,
      thinkingMode,
      useSearch: false,
      analyzeCode: shouldAnalyzeCode,
    });
  };

  const translateTranscriptLive = async (rawText: string, existingPrefix: string) => {
    const reqId = ++translateReqIdRef.current;
    setIsTranslatingSpeech(true);
    try {
      const resp = await fetch('/api/audio/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          targetLanguage: resolvedTranslationTarget,
        }),
      });
      const data = (await resp.json()) as { text?: string };
      if (reqId === translateReqIdRef.current && data.text) {
        const combined = mergeDictationTranscript(existingPrefix, data.text);
        setInput(combined);
        return combined;
      }
    } catch {
      // Keep original text on network hiccup
    } finally {
      if (reqId === translateReqIdRef.current) {
        setIsTranslatingSpeech(false);
      }
    }
    return mergeDictationTranscript(existingPrefix, rawText);
  };

  const handleToggleDictation = async () => {
    if (isDictating) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop error if recognition already ended
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsDictating(false);
      textareaRef.current?.focus();
      return;
    }

    const basePrefix = inputRef.current;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (SpeechRec && settings.whisperRecognition) {
      try {
        const rec = new SpeechRec() as {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: (ev: { results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        };
        const speechLang =
          settings.language === 'auto' && containsArabicText(basePrefix)
            ? 'ar-EG'
            : resolveSpeechLocale(
                settings.language,
                typeof navigator !== 'undefined' ? navigator.language : undefined,
              );
        rec.lang = speechLang;
        rec.continuous = true;
        rec.interimResults = true;

        rec.onresult = (event) => {
          const segments: string[] = [];
          let hasFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            const seg = event.results[i][0]?.transcript?.trim();
            if (seg) segments.push(seg);
            if (event.results[i].isFinal) hasFinal = true;
          }
          const cleanTranscript = segments.join(' ').trim();
          const immediateCombined = mergeDictationTranscript(basePrefix, cleanTranscript);
          setInput(immediateCombined);

          if (micTranslateActive && cleanTranscript && hasFinal) {
            void translateTranscriptLive(cleanTranscript, basePrefix);
          }
        };

        rec.onerror = () => {
          setIsDictating(false);
        };
        rec.onend = () => {
          setIsDictating(false);
        };
        recognitionRef.current = rec;
        setIsDictating(true);
        rec.start();
        return;
      } catch {
        // Fallback to MediaRecorder -> /api/audio/transcribe
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      let liveReqInFlight = false;
      let stopped = false;

      const transcribeCurrentBlob = async () => {
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const base64 = await fileToBase64(blob);
        const resp = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64,
            mimeType: blob.type || 'audio/webm',
            languageHint: settings.language,
            translateTo: micTranslateActive ? resolvedTranslationTarget : 'off',
          }),
        });
        const data = (await resp.json()) as { text?: string };
        if (data.text) {
          setInput(mergeDictationTranscript(basePrefix, data.text));
        }
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
        if (!stopped && !liveReqInFlight && chunks.length > 0) {
          liveReqInFlight = true;
          void transcribeCurrentBlob()
            .catch(() => undefined)
            .finally(() => {
              liveReqInFlight = false;
            });
        }
      };
      recorder.onstop = async () => {
        stopped = true;
        stream.getTracks().forEach((tr) => tr.stop());
        try {
          await transcribeCurrentBlob();
        } catch {
          // Ignore transcription failure
        }
        setIsDictating(false);
        textareaRef.current?.focus();
      };
      mediaRecorderRef.current = recorder;
      setIsDictating(true);
      recorder.start(1600);
    } catch {
      setIsDictating(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCurrent();
  };

  const handleCopyMsg = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const runSandboxCode = (code: string, language: string) => {
    setSandboxState({ code, language });
    setSandboxLogs([]);
    const lang = language.toLowerCase();
    if (lang === 'html' || lang === 'htm') {
      setSandboxHtml(code);
      return;
    }
    const safeCode = code.replace(/<\/script>/gi, '<\\/script>');
    setSandboxHtml(`<!doctype html><html><body style="font-family:sans-serif;background:#090d16;color:#e2e8f0;padding:12px;"><script>
      const send = (type, args) => parent.postMessage({ source: 'zora-sandbox', line: '[' + type + '] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*');
      console.log = (...a) => send('LOG', a);
      console.error = (...a) => send('ERR', a);
      try { ${safeCode} } catch (e) { send('ERR', [e.message]); }
    </script></body></html>`);
  };

  const renderToolLabel = (_tool: string) => {
    return t.chat.transformingFile;
  };

  return (
    <div
      className="relative flex-1 flex flex-col h-full min-w-0 bg-gradient-to-b from-slate-50 via-white to-slate-100 dark:from-[#090D18] dark:via-[#0B1020] dark:to-[#080B14]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="absolute inset-0 z-40 bg-sky-950/80 backdrop-blur-sm border-2 border-dashed border-sky-400 flex items-center justify-center p-6">
          <div className="text-center space-y-2">
            <Paperclip className="w-10 h-10 text-sky-300 mx-auto" />
            <p className="text-base font-semibold text-white">{t.chat.dropFilesHere}</p>
          </div>
        </div>
      )}

      {/* Clean Top Header — NO model selector, NO extra menus */}
      <header className="flex items-center justify-between gap-3 px-4 md:px-6 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/75 dark:bg-[#0B101D]/80 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-sky-400/40 shadow-md shadow-sky-500/20 shrink-0">
            <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onRenameConversation(titleDraft.trim() || conversation.title);
                  setEditingTitle(false);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => {
                    onRenameConversation(titleDraft.trim() || conversation.title);
                    setEditingTitle(false);
                  }}
                  autoFocus
                  className="px-2 py-0.5 text-sm font-semibold rounded bg-slate-100 dark:bg-slate-800 border border-sky-400 text-slate-900 dark:text-white focus:outline-none"
                />
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 dark:text-white font-display truncate">
                  ZORA
                </h1>
                <span className="hidden sm:inline text-xs text-slate-400">·</span>
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                  {conversation.title}
                </span>
              </div>
            )}
            <p className="text-xs text-sky-600 dark:text-sky-400 truncate">
              {t.onlineTagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePreview}
            aria-pressed={previewOpen}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              previewOpen
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-400/40'
                : 'bg-slate-100 dark:bg-[#131B2E] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-sky-400/40'
            }`}
          >
            {t.chat.preview}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Conversation Options"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div className="absolute end-0 mt-1.5 w-44 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-30 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTitle(true);
                    setMenuOpen(false);
                  }}
                  className="w-full text-start px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  Rename Chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTogglePin(conversation.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 text-start px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>{conversation.pinned ? 'Unpin Chat' : 'Pin Chat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportConversation(conversation.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 text-start px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Markdown</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Chat Transcript */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-5">
        {messages.length === 0 && !isStreaming ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8 space-y-4">
            <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-sky-400/50 shadow-2xl shadow-sky-500/25">
              <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white font-display">{t.chat.emptyTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{t.chat.emptySubtitle}</p>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const hasThought = Boolean(msg.thinkingSummary);
              const thoughtOpen = Boolean(expandedThoughts[msg.id]);

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] space-y-1.5">
                      {msg.source === 'call' && (
                        <div className="flex justify-end">
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-400">
                            <Phone className="w-2.5 h-2.5" />
                            {t.chat.callTurnBadge}
                          </span>
                        </div>
                      )}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {msg.attachments.map((att, idx) =>
                            att.previewUrl ? (
                              <img
                                key={idx}
                                src={att.previewUrl}
                                alt={att.name}
                                className="w-24 h-24 rounded-xl object-cover border border-sky-400/40"
                              />
                            ) : (
                              <div
                                key={idx}
                                className="px-3 py-1.5 rounded-lg bg-slate-800/80 text-xs text-slate-200 flex items-center gap-1.5"
                              >
                                <FileText className="w-3.5 h-3.5 text-sky-400" />
                                <span className="truncate max-w-[140px]">{att.name}</span>
                              </div>
                            ),
                          )}
                        </div>
                      )}
                      <div dir="auto" className="px-4 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/15 text-[15px] leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              }

              const codeCount = extractCodeArtifacts(msg.content).length;

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-sky-400/35 shrink-0 mt-1">
                    <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 zora-glass zora-glow-border rounded-2xl p-4 md:p-5 text-slate-800 dark:text-slate-100 space-y-3">
                    {msg.source === 'call' && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-400">
                        <Phone className="w-3 h-3" />
                        <span>{t.chat.callTurnBadge}</span>
                      </div>
                    )}

                    {hasThought && (
                      <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3 py-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThoughts((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                          }
                          className="w-full flex items-center justify-between text-indigo-600 dark:text-indigo-300 font-medium"
                        >
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{t.chat.thinkingProcess}</span>
                          </span>
                          {thoughtOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        {thoughtOpen && (
                          <p className="mt-2 text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {msg.thinkingSummary}
                          </p>
                        )}
                      </div>
                    )}

                    {msg.content && (
                      <MarkdownRenderer content={msg.content} onOpenCode={runSandboxCode} />
                    )}

                    {msg.media && msg.media.length > 0 && (
                      <div className="space-y-3 pt-1">
                        {msg.media.map((m) => (
                          <InlineMediaCard
                            key={m.id}
                            item={m}
                            onUsePrompt={(promptText) => setInput(promptText)}
                          />
                        ))}
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {t.chat.sources}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {msg.citations.map((cit: CitationItem) => (
                            <a
                              key={cit.uri}
                              href={cit.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300 hover:bg-sky-500/20 transition-colors"
                            >
                              <span className="truncate max-w-[200px]">{cit.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/70 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onMessageFeedback(msg.id, 'up')}
                          aria-label="Helpful response"
                          className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors ${
                            msg.feedback === 'up' ? 'text-sky-400' : ''
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMessageFeedback(msg.id, 'down')}
                          aria-label="Unhelpful response"
                          className={`p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors ${
                            msg.feedback === 'down' ? 'text-rose-400' : ''
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMsg(msg.id, msg.content)}
                          aria-label={t.chat.copy}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                        >
                          {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === msg.id ? t.chat.copied : t.chat.copy}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSpeakMessage(msg.content, msg.id)}
                          aria-label={t.chat.listen}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors ${
                            speakingMsgId === msg.id ? 'text-sky-400' : ''
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{t.chat.listen}</span>
                        </button>
                        <button
                          type="button"
                          onClick={onRegenerateLast}
                          aria-label={t.chat.regenerate}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {codeCount > 0 && (
                        <span className="text-[11px] text-slate-400">
                          {codeCount} code {codeCount === 1 ? 'snippet' : 'snippets'} in Preview
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Streaming Assistant Card */}
            {isStreaming && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-sky-400/50 shrink-0 mt-1 animate-pulse">
                  <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 zora-glass zora-glow-border rounded-2xl p-4 md:p-5 space-y-3">
                  {streamingThought && (
                    <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-300 whitespace-pre-wrap">
                      <p className="font-semibold mb-1">{t.chat.thinkingProcess}</p>
                      {streamingThought}
                    </div>
                  )}
                  {activeToolStatus && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-xs text-sky-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{renderToolLabel(activeToolStatus)}</span>
                    </div>
                  )}
                  {streamingText ? (
                    <MarkdownRenderer content={streamingText} onOpenCode={runSandboxCode} />
                  ) : !activeToolStatus ? (
                    <div className="flex items-center gap-2 text-sm text-sky-400">
                      <Sparkles className="w-4 h-4 animate-spin" />
                      <span>ZORA is thinking...</span>
                    </div>
                  ) : null}
                  {streamingMedia.length > 0 && (
                    <div className="space-y-3 pt-1">
                      {streamingMedia.map((m) => (
                        <InlineMediaCard key={m.id} item={m} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
                {errorMsg}
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Composer with Live Mic (No auto-send) + Analyze Code Bar */}
      <div className="px-4 md:px-8 pb-20 md:pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#0A0F1C]/90 backdrop-blur-lg">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#141D32] border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt={att.name} className="w-7 h-7 rounded object-cover" />
                  ) : (
                    <FileText className="w-4 h-4 text-sky-400" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium truncate max-w-[120px] text-slate-800 dark:text-slate-200">{att.name}</p>
                    <p className="text-[10px] text-slate-400">{formatFileSize(att.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    aria-label={`Remove ${att.name}`}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {analyzeCodeMode && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs text-sky-600 dark:text-sky-300">
              <div className="flex items-center gap-2 min-w-0">
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate font-medium">{t.chat.analyzeCodeActiveHint}</span>
              </div>
              <button
                type="button"
                onClick={() => setAnalyzeCodeMode(false)}
                aria-label="Exit Analyze Code mode"
                className="text-sky-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleFormSubmit}
            className="flex flex-col sm:flex-row sm:items-end gap-1.5 p-2 rounded-2xl bg-slate-100 dark:bg-[#12192C] border border-slate-200 dark:border-slate-700/80 focus-within:border-sky-400/70 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.py,.html,.css"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitCurrent();
                }
              }}
              placeholder={analyzeCodeMode ? t.chat.analyzeCodePlaceholder : t.chat.placeholder}
              rows={1}
              className="w-full sm:flex-1 sm:order-2 bg-transparent resize-none py-2 px-2 sm:px-1.5 text-sm leading-5 min-h-[56px] sm:min-h-[38px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-32"
            />

            <div className="flex items-center justify-between gap-1 sm:contents">
              <div className="flex items-center gap-1 sm:order-1 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t.chat.attachFile}
                  title={t.chat.attachFile}
                  className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenCamera}
                  aria-label={t.chat.camera}
                  title={t.chat.camera}
                  className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1 sm:order-3 shrink-0">
                {/* Live Speech Translation Toggle */}
                <button
                  type="button"
                  onClick={() => setMicTranslateActive((v) => !v)}
                  aria-pressed={micTranslateActive}
                  aria-label={`${t.chat.translateSpeech}: ${resolvedTranslationTarget}`}
                  title={`${t.chat.translateSpeech} (${resolvedTranslationTarget})`}
                  className={`p-2 rounded-xl transition-colors shrink-0 flex items-center gap-1 text-[11px] font-medium ${
                    micTranslateActive
                      ? 'bg-sky-500/20 text-sky-500 dark:text-sky-300 border border-sky-400/40'
                      : 'text-slate-500 dark:text-slate-400 hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {isTranslatingSpeech ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-4 h-4" />}
                  {micTranslateActive && <span className="hidden sm:inline">{resolvedTranslationTarget.slice(0, 2).toUpperCase()}</span>}
                </button>

                {/* Microphone Dictation Button */}
                <button
                  type="button"
                  onClick={handleToggleDictation}
                  aria-label={t.chat.holdToSpeak}
                  title={t.chat.holdToSpeak}
                  className={`p-2 rounded-xl transition-colors shrink-0 ${
                    isDictating
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'text-slate-500 dark:text-slate-400 hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>

                {/* Hands-free Voice Call Button */}
                <button
                  type="button"
                  onClick={onOpenVoiceMode}
                  aria-label={t.chat.voiceCall}
                  title={t.chat.voiceCall}
                  className="p-1.5 rounded-full border border-sky-400/50 shadow-md shadow-sky-500/20 hover:scale-105 transition-transform shrink-0"
                >
                  <img src={ZORA_ORB} alt={t.chat.voiceCall} className="w-6 h-6 rounded-full object-cover" />
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    aria-label="Stop generating"
                    className="p-2.5 rounded-xl bg-rose-500 text-white hover:bg-rose-400 transition-colors shrink-0"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    aria-label={t.chat.send}
                    className="p-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white hover:brightness-110 transition-all shrink-0 shadow-md shadow-sky-500/20"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Bar under the chat input: Analyze Code + Attach + Deep Think */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAnalyzeCodeMode((prev) => {
                    const next = !prev;
                    if (next) {
                      setTimeout(() => textareaRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                aria-pressed={analyzeCodeMode}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  analyzeCodeMode
                    ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300 border-sky-400/60'
                    : 'bg-slate-100 dark:bg-[#141D32] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-400/50 hover:text-sky-600 dark:hover:text-sky-300'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                <span>{t.chat.analyzeCode}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label={t.chat.attachFile}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#141D32] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400/50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setThinkingMode((v) => !v)}
                aria-pressed={thinkingMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  thinkingMode
                    ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border-indigo-400/50'
                    : 'bg-slate-100 dark:bg-[#141D32] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>{t.chat.thinking}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md zora-glass rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{t.chat.camera}</h3>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {cameraError ? (
              <p className="text-xs text-rose-400 py-8 text-center">{cameraError}</p>
            ) : (
              <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-black aspect-video object-cover" />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              {!cameraError && (
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400"
                >
                  Capture &amp; Attach
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Code Sandbox Modal */}
      {sandboxState && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl zora-glass rounded-2xl p-4 space-y-3 border border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Play className="w-4 h-4 text-emerald-400" />
                <span>Sandbox ({sandboxState.language})</span>
              </div>
              <button
                type="button"
                onClick={() => setSandboxState(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {sandboxLogs.length > 0 && (
              <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs max-h-40 overflow-y-auto">
                {sandboxLogs.join('\n')}
              </pre>
            )}
            <iframe
              title="Inline Sandbox"
              srcDoc={sandboxHtml}
              sandbox="allow-scripts"
              className="w-full h-72 rounded-xl bg-white border border-slate-700"
            />
          </div>
        </div>
      )}
    </div>
  );
};
