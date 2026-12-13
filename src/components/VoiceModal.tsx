import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, MessageSquare, Mic, MicOff, PhoneOff, Send, X } from 'lucide-react';
import type { CallTranscriptLine, UserSettings } from '../types/zora';
import type { Translations } from '../i18n/translations';
import { clampVoiceSpeed } from '../utils/zoraLogic';

interface VoiceModalProps {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  memories: Array<{ title: string; content: string }>;
  conversationSummary: string;
  userDisplayName?: string | null;
  onSaveCallTurn: (userText: string, assistantText: string) => void;
  t: Translations;
}

const ZORA_ORB = '/src/assets/images/zora_orb_logo_1797173435819.jpg';

function formatCallDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function pcmFloatToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToFloat32Pcm(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const VoiceModal: React.FC<VoiceModalProps> = ({
  open,
  onClose,
  settings,
  memories,
  conversationSummary,
  userDisplayName,
  onSaveCallTurn,
  t,
}) => {
  const [status, setStatus] = useState<'connecting' | 'listening' | 'speaking' | 'error'>('connecting');
  const [muted, setMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [callLines, setCallLines] = useState<CallTranscriptLine[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  const mutedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  const transcriptRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const userDraftRef = useRef('');
  const assistantDraftRef = useRef('');
  const voiceSpeedRef = useRef(clampVoiceSpeed(settings.voiceSpeed));

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    voiceSpeedRef.current = clampVoiceSpeed(settings.voiceSpeed);
  }, [settings.voiceSpeed]);

  const flushPendingTurn = useCallback(() => {
    const u = userDraftRef.current.trim();
    const a = assistantDraftRef.current.trim();
    if (!u && !a) return;

    const now = new Date().toISOString();
    const additions: CallTranscriptLine[] = [];
    if (u) {
      additions.push({ id: `call_u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, role: 'user', text: u, createdAt: now });
    }
    if (a) {
      additions.push({ id: `call_a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, role: 'assistant', text: a, createdAt: now });
    }
    setCallLines((prev) => [...prev, ...additions]);
    onSaveCallTurn(u, a);

    userDraftRef.current = '';
    assistantDraftRef.current = '';
    setLiveUserDraft('');
    setLiveAssistantDraft('');
  }, [onSaveCallTurn]);

  const stopAudioQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
  }, []);

  const cleanupSession = useCallback(() => {
    stopAudioQueue();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }
  }, [stopAudioQueue]);

  // Call timer (MM:SS)
  useEffect(() => {
    if (!open) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [open]);

  // Smart transcript auto-scroll ONLY when near bottom
  const handleTranscriptScroll = () => {
    const el = transcriptRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 48;
    isNearBottomRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom);
  };

  const scrollToLatest = useCallback(() => {
    const el = transcriptRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const el = transcriptRef.current;
    if (!el) return;
    if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else if (callLines.length > 0 || liveUserDraft || liveAssistantDraft) {
      setShowJumpToLatest(true);
    }
  }, [open, callLines.length, liveUserDraft, liveAssistantDraft]);

  // Luminous plasma wave canvas animation
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let tStep = 0;

    const draw = () => {
      const canvas = waveCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const amp = status === 'speaking' ? 24 : status === 'listening' && !muted ? 14 : 5;
          const layers = [
            { color: 'rgba(56, 189, 248, 0.72)', freq: 0.018, speed: 0.05, phase: 0 },
            { color: 'rgba(129, 140, 248, 0.62)', freq: 0.024, speed: 0.04, phase: 1.5 },
            { color: 'rgba(192, 132, 252, 0.45)', freq: 0.014, speed: 0.06, phase: 3.0 },
          ];

          for (const layer of layers) {
            ctx.beginPath();
            ctx.strokeStyle = layer.color;
            ctx.lineWidth = 2.5;
            for (let x = 0; x <= w; x += 4) {
              const env = Math.sin((x / w) * Math.PI);
              const y =
                h / 2 +
                Math.sin(x * layer.freq + tStep * layer.speed * 20 + layer.phase) * amp * env;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }
      tStep += 0.04;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open, status, muted]);

  useEffect(() => {
    if (!open) {
      cleanupSession();
      return;
    }

    let cancelled = false;
    setStatus('connecting');
    setErrorMsg(null);
    setCallLines([]);
    userDraftRef.current = '';
    assistantDraftRef.current = '';
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    isNearBottomRef.current = true;
    setShowJumpToLatest(false);

    const start = async () => {
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/api/live?voice=${encodeURIComponent(
          settings.voiceName || 'Zephyr',
        )}&lang=${encodeURIComponent(settings.language)}&personality=${encodeURIComponent(settings.personality)}`;

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const outputCtx = new AudioContext({ sampleRate: 24000 });
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'context',
              memories,
              conversationSummary,
              customPrompt: settings.systemPrompt,
              userProfile: userDisplayName ? { displayName: userDisplayName } : undefined,
            }),
          );
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          const msg = JSON.parse(String(event.data || '{}')) as {
            type?: string;
            data?: string;
            text?: string;
            error?: string;
          };

          if (msg.type === 'ready') {
            setStatus('listening');
          } else if (msg.type === 'inputTranscript' && msg.text) {
            userDraftRef.current += msg.text;
            setLiveUserDraft(userDraftRef.current);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            setStatus('speaking');
            assistantDraftRef.current += msg.text;
            setLiveAssistantDraft(assistantDraftRef.current);
          } else if (msg.type === 'audio' && msg.data && outputCtxRef.current) {
            setStatus('speaking');
            const pcm = base64ToFloat32Pcm(msg.data);
            const buf = outputCtxRef.current.createBuffer(1, pcm.length, 24000);
            buf.getChannelData(0).set(pcm);
            const src = outputCtxRef.current.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = voiceSpeedRef.current;
            src.connect(outputCtxRef.current.destination);
            const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buf.duration / voiceSpeedRef.current;
            activeSourcesRef.current.push(src);
            src.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
            };
          } else if (msg.type === 'interrupted') {
            stopAudioQueue();
            flushPendingTurn();
            setStatus('listening');
          } else if (msg.type === 'turnComplete') {
            flushPendingTurn();
            setStatus('listening');
          } else if (msg.type === 'error') {
            setErrorMsg(msg.error || 'Voice call error.');
            setStatus('error');
          }
        };

        ws.onerror = () => {
          if (!cancelled) {
            setErrorMsg('Unable to connect to ZORA Live Voice.');
            setStatus('error');
          }
        };

        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          micStreamRef.current = stream;
          const inputCtx = new AudioContext({ sampleRate: 16000 });
          inputCtxRef.current = inputCtx;
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          source.connect(processor);
          processor.connect(inputCtx.destination);
          processor.onaudioprocess = (ev) => {
            if (mutedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const channel = ev.inputBuffer.getChannelData(0);
            wsRef.current.send(JSON.stringify({ audio: pcmFloatToBase64(channel) }));
          };
        } catch {
          setErrorMsg('Microphone unavailable — you can still type inside the call below.');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to start voice call.');
          setStatus('error');
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      cleanupSession();
    };
  }, [
    open,
    settings.language,
    settings.voiceName,
    settings.personality,
    settings.systemPrompt,
    memories,
    conversationSummary,
    userDisplayName,
    cleanupSession,
    stopAudioQueue,
    flushPendingTurn,
  ]);

  if (!open) return null;

  const handleCloseCall = () => {
    flushPendingTurn();
    cleanupSession();
    onClose();
  };

  const handleSendTextTurn = (e: React.FormEvent) => {
    e.preventDefault();
    const text = textInput.trim();
    if (!text) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      flushPendingTurn();
      userDraftRef.current = text;
      setLiveUserDraft(text);
      assistantDraftRef.current = '';
      setLiveAssistantDraft('');
      wsRef.current.send(JSON.stringify({ text }));
      setTextInput('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ZORA Voice Call"
      className="fixed inset-0 z-50 bg-[#050811]/95 backdrop-blur-2xl flex flex-col items-center justify-between p-4 md:p-6 text-slate-100"
    >
      {/* Top Bar: ZORA Avatar + Title + Live Timer + Close */}
      <div className="w-full max-w-2xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-sky-400/50 shadow-md shadow-sky-500/25">
            <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 font-display">
              {status === 'connecting' ? t.voice.connecting : t.voice.listening}
            </h2>
            <p className="text-[11px] font-mono text-sky-400" data-testid="call-timer">
              {formatCallDuration(elapsedSeconds)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCloseCall}
          aria-label="Close Voice Call"
          className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Centerpiece: ZORA Avatar Orb + Wave + Scrollable Live Call Transcript */}
      <div className="w-full max-w-2xl flex-1 min-h-0 flex flex-col items-center justify-center gap-4 my-3">
        <div className="relative flex flex-col items-center">
          <div className="relative flex items-center justify-center mb-1">
            <div className="absolute w-24 h-24 rounded-full border border-sky-400/25 animate-ping" />
            <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-sky-400/60 shadow-2xl shadow-sky-500/30">
              <img src={ZORA_ORB} alt="ZORA" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
          </div>
          <canvas ref={waveCanvasRef} width={460} height={68} className="w-full max-w-sm h-16" />
        </div>

        {/* Scrollable Call Transcript (mouse, touch, and keyboard accessible) */}
        <div className="relative w-full flex-1 min-h-[160px] max-h-[340px]">
          <div
            ref={transcriptRef}
            tabIndex={0}
            aria-label="Call transcript"
            onScroll={handleTranscriptScroll}
            onKeyDown={(e) => {
              const el = transcriptRef.current;
              if (!el) return;
              if (e.key === 'ArrowDown') el.scrollBy({ top: 48, behavior: 'smooth' });
              if (e.key === 'ArrowUp') el.scrollBy({ top: -48, behavior: 'smooth' });
              if (e.key === 'PageDown') el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' });
              if (e.key === 'PageUp') el.scrollBy({ top: -el.clientHeight * 0.8, behavior: 'smooth' });
            }}
            className="w-full h-full overflow-y-auto overscroll-contain rounded-2xl bg-slate-900/70 border border-slate-800 p-4 space-y-2.5 focus:outline-none focus:ring-2 focus:ring-sky-400/50 touch-pan-y"
          >
            {callLines.length === 0 && !liveUserDraft && !liveAssistantDraft ? (
              <p className="text-xs text-slate-400 text-center py-8">
                {errorMsg || t.voice.transcriptEmpty}
              </p>
            ) : (
              <>
                {callLines.map((line) => (
                  <div
                    key={line.id}
                    dir="auto"
                    className={`flex gap-2 text-xs leading-relaxed ${
                      line.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[82%] px-3 py-2 rounded-xl ${
                        line.role === 'user'
                          ? 'bg-sky-500/20 text-sky-100 border border-sky-400/30'
                          : 'bg-slate-800/90 text-slate-100 border border-slate-700'
                      }`}
                    >
                      <span className="block text-[10px] font-semibold opacity-70 mb-0.5">
                        {line.role === 'user' ? 'You' : 'ZORA'}
                      </span>
                      {line.text}
                    </div>
                  </div>
                ))}

                {liveUserDraft && (
                  <div dir="auto" className="flex justify-end text-xs">
                    <div className="max-w-[82%] px-3 py-2 rounded-xl bg-sky-500/15 text-sky-200 border border-sky-400/25 italic">
                      <span className="block text-[10px] font-semibold opacity-70 mb-0.5">You</span>
                      {liveUserDraft}
                    </div>
                  </div>
                )}

                {liveAssistantDraft && (
                  <div dir="auto" className="flex justify-start text-xs">
                    <div className="max-w-[82%] px-3 py-2 rounded-xl bg-slate-800/80 text-slate-100 border border-indigo-400/30">
                      <span className="block text-[10px] font-semibold text-sky-400 mb-0.5">ZORA</span>
                      {liveAssistantDraft}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {showJumpToLatest && (
            <button
              type="button"
              onClick={scrollToLatest}
              className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-semibold shadow-lg hover:bg-sky-400 transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>{t.voice.jumpToLatest}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSendTextTurn} className="w-full max-w-md flex items-center gap-2">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={t.voice.typeInstead}
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            aria-label="Send call text"
            className="p-2 rounded-xl bg-sky-500 text-slate-950 hover:bg-sky-400"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Bottom Controls: Mute | End Call | Text Mode */}
      <div className="flex items-center justify-center gap-6 pb-1">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="flex flex-col items-center gap-1.5 text-xs text-slate-300 hover:text-white"
        >
          <span className="w-12 h-12 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center">
            {muted ? <MicOff className="w-5 h-5 text-amber-400" /> : <Mic className="w-5 h-5" />}
          </span>
          <span>{muted ? t.voice.unmute : t.voice.mute}</span>
        </button>

        <button
          type="button"
          onClick={handleCloseCall}
          className="flex flex-col items-center gap-1.5 text-xs text-rose-300 hover:text-rose-200"
        >
          <span className="w-12 h-12 rounded-2xl bg-rose-600/90 hover:bg-rose-500 border border-rose-400/50 flex items-center justify-center text-white shadow-lg shadow-rose-500/30">
            <PhoneOff className="w-5 h-5" />
          </span>
          <span>{t.voice.endCall}</span>
        </button>

        <button
          type="button"
          onClick={handleCloseCall}
          className="flex flex-col items-center gap-1.5 text-xs text-slate-300 hover:text-white"
        >
          <span className="w-12 h-12 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </span>
          <span>{t.voice.textMode}</span>
        </button>
      </div>
    </div>
  );
};
