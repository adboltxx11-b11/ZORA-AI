/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import { auth, testConnection } from './firebase';
import { getTranslations } from './i18n/translations';
import {
  clearAllLocalData,
  createSeedData,
  deleteConversationRecord,
  deleteMemory,
  loadConversations,
  loadFiles,
  loadMemories,
  loadMessages,
  loadProjects,
  loadSettings,
  saveConversation,
  saveMemory,
  saveMessage,
  saveProject,
  saveSettings,
  syncUserProfile,
  DEFAULT_SETTINGS,
} from './services/storageService';
import type {
  AttachmentItem,
  ChatMediaItem,
  ChatMessage,
  CitationItem,
  CodeArtifact,
  Conversation,
  MemoryItem,
  NavSection,
  ProjectItem,
  UserFileItem,
  UserSettings,
} from './types/zora';
import {
  buildConversationSummary,
  buildMemorySummaryContext,
  clampText,
  clampVoiceSpeed,
  createSafeDocId,
  exportConversationAsMarkdown,
  extractCodeArtifacts,
} from './utils/zoraLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { ChatWorkspace } from './components/ChatWorkspace';
import { PreviewPanel } from './components/PreviewPanel';
import { SettingsView } from './components/SettingsView';
import { VoiceModal } from './components/VoiceModal';

function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ZoraAppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('chat');
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [draftConversation, setDraftConversation] = useState<Conversation | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string>('');
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [files, setFiles] = useState<UserFileItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);

  const [previewOpen, setPreviewOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : true,
  );
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingThought, setStreamingThought] = useState('');
  const [streamingMedia, setStreamingMedia] = useState<ChatMediaItem[]>([]);
  const [activeToolStatus, setActiveToolStatus] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [liveCitations, setLiveCitations] = useState<CitationItem[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cloudUid = user && user.emailVerified ? user.uid : null;
  const t = useMemo(() => getTranslations(settings.language), [settings.language]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onResize = () => {
      if (window.innerWidth < 1024) {
        setPreviewOpen(false);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && Boolean(media?.matches));
      root.classList.toggle('dark', dark);
    };
    applyTheme();
    media?.addEventListener?.('change', applyTheme);

    const resolvedDir =
      settings.language === 'ar'
        ? 'rtl'
        : settings.language === 'auto' &&
            typeof navigator !== 'undefined' &&
            navigator.language.toLowerCase().startsWith('ar')
          ? 'rtl'
          : settings.direction || 'ltr';

    root.dir = resolvedDir;
    root.lang =
      settings.language === 'auto'
        ? typeof navigator !== 'undefined'
          ? navigator.language
          : 'en'
        : settings.language || 'en';
    root.classList.remove('zora-font-sm', 'zora-font-md', 'zora-font-lg');
    root.classList.add(`zora-font-${settings.fontSize || 'md'}`);

    return () => media?.removeEventListener?.('change', applyTheme);
  }, [settings.theme, settings.direction, settings.language, settings.fontSize]);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const loadAll = async () => {
      setLoadingWorkspace(true);
      try {
        if (cloudUid && user) {
          await syncUserProfile({
            uid: cloudUid,
            displayName: user.displayName,
            email: user.email,
            photoURL: user.photoURL,
          }).catch(() => undefined);
        }

        const [loadedSettings, loadedConvs, loadedProjects, loadedFiles, loadedMemories] = await Promise.all([
          loadSettings(cloudUid),
          loadConversations(cloudUid),
          loadProjects(cloudUid),
          loadFiles(cloudUid),
          loadMemories(cloudUid),
        ]);

        if (cancelled) return;
        setSettings(loadedSettings);

        let finalConvs = loadedConvs;
        let didSeed = false;
        if (finalConvs.length === 0) {
          didSeed = true;
          const seed = createSeedData(cloudUid);
          finalConvs = seed.conversations.map((c) => ({ ...c, userId: cloudUid || 'guest' }));
          const firstConv = finalConvs[0];
          const firstMsgs = (seed.messages[firstConv.id] || []).map((m) => ({
            ...m,
            userId: cloudUid || 'guest',
          }));
          setMessagesByConv({ [firstConv.id]: firstMsgs });
          try {
            await saveConversation(cloudUid, firstConv);
            for (const msg of firstMsgs) {
              await saveMessage(cloudUid, msg);
            }
          } catch {
            // Local cache still holds the seed workspace if cloud sync fails
          }
        }

        setConversations(finalConvs);
        const firstId = finalConvs[0]?.id || '';
        setActiveConversationId(firstId);
        setProjects(loadedProjects);
        setFiles(loadedFiles);
        setMemories(loadedMemories);

        if (firstId && !didSeed) {
          const msgs = await loadMessages(cloudUid, firstId);
          if (!cancelled && msgs.length > 0) {
            setMessagesByConv((prev) => ({ ...prev, [firstId]: msgs }));
          }
        }
      } catch (err) {
        console.error('Workspace load warning:', err);
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [authReady, cloudUid, user]);

  useEffect(() => {
    if (!authReady || !activeConversationId) return;
    if (draftConversation?.id === activeConversationId) return;
    if (messagesByConv[activeConversationId]) return;
    let cancelled = false;
    void loadMessages(cloudUid, activeConversationId)
      .then((msgs) => {
        if (!cancelled) {
          setMessagesByConv((prev) => ({ ...prev, [activeConversationId]: msgs }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authReady, activeConversationId, cloudUid, messagesByConv, draftConversation]);

  // Automatic polling for any pending generated video inside chat messages
  useEffect(() => {
    const pendingItems: Array<{ convId: string; msgId: string; mediaId: string; interactionId: string }> = [];
    for (const [convId, msgs] of Object.entries(messagesByConv)) {
      for (const msg of msgs) {
        for (const m of msg.media || []) {
          if (m.kind === 'video' && m.status === 'pending' && m.interactionId) {
            pendingItems.push({ convId, msgId: msg.id, mediaId: m.id, interactionId: m.interactionId });
          }
        }
      }
    }
    if (pendingItems.length === 0) return;

    const timer = setInterval(async () => {
      for (const item of pendingItems) {
        try {
          const resp = await fetch(`/api/video/status/${encodeURIComponent(item.interactionId)}`);
          const data = (await resp.json()) as {
            status?: string;
            videoDataUrl?: string;
            error?: string;
          };
          if (data.error || data.status === 'failed' || data.status === 'cancelled') {
            setMessagesByConv((prev) => ({
              ...prev,
              [item.convId]: (prev[item.convId] || []).map((msg) =>
                msg.id !== item.msgId
                  ? msg
                  : {
                      ...msg,
                      media: (msg.media || []).map((m) =>
                        m.id === item.mediaId
                          ? { ...m, status: 'error', error: data.error || 'Video generation failed.' }
                          : m,
                      ),
                    },
              ),
            }));
          } else if (data.videoDataUrl) {
            setMessagesByConv((prev) => ({
              ...prev,
              [item.convId]: (prev[item.convId] || []).map((msg) =>
                msg.id !== item.msgId
                  ? msg
                  : {
                      ...msg,
                      media: (msg.media || []).map((m) =>
                        m.id === item.mediaId ? { ...m, status: 'ready', url: data.videoDataUrl } : m,
                      ),
                    },
              ),
            }));
          }
        } catch {
          // Keep polling
        }
      }
    }, 4500);

    return () => clearInterval(timer);
  }, [messagesByConv]);

  const activeConversation: Conversation = useMemo(() => {
    if (draftConversation && draftConversation.id === activeConversationId) {
      return draftConversation;
    }
    const found = conversations.find((c) => c.id === activeConversationId);
    if (found) return found;
    return (
      conversations[0] || {
        id: createSafeDocId('conv'),
        userId: cloudUid || 'guest',
        title: t.chat.newChat,
        pinned: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  }, [draftConversation, conversations, activeConversationId, cloudUid, t.chat.newChat]);

  const activeMessages = useMemo(
    () => messagesByConv[activeConversation.id] || [],
    [messagesByConv, activeConversation.id],
  );

  const sharedMemories = useMemo(
    () => buildMemorySummaryContext(memories, settings.memoryEnabled),
    [memories, settings.memoryEnabled],
  );

  const conversationSummary = useMemo(
    () => buildConversationSummary(activeMessages),
    [activeMessages],
  );

  const previewCodeArtifacts: CodeArtifact[] = useMemo(() => {
    const combined: CodeArtifact[] = [];
    for (const m of activeMessages) {
      if (m.role === 'assistant') {
        combined.push(...extractCodeArtifacts(m.content));
        for (const med of m.media || []) {
          if (med.kind === 'website' && med.html) {
            combined.push({ language: 'html', title: med.title, code: med.html });
          }
        }
      }
    }
    if (streamingText) {
      combined.push(...extractCodeArtifacts(streamingText));
    }
    if (combined.length === 0) {
      return [
        {
          language: 'typescript',
          title: 'ZORA Preview',
          code: `// Ask ZORA in any language to write, explain, or analyze code.\nconst greet = (lang: string) => \`Ready in \${lang}\`;`,
        },
      ];
    }
    return combined.slice(-3).reverse();
  }, [activeMessages, streamingText]);

  const previewGeneratedImages = useMemo(() => {
    const fromMsgs: string[] = [];
    for (const m of activeMessages) {
      for (const med of m.media || []) {
        if (med.kind === 'image' && med.url) fromMsgs.push(med.url);
      }
    }
    const fromProjects = projects.filter((p) => p.kind === 'image' && p.mediaUrl).map((p) => p.mediaUrl as string);
    return [...fromMsgs.reverse(), ...fromProjects];
  }, [activeMessages, projects]);

  const previewCitations = useMemo(() => {
    const map = new Map<string, CitationItem>();
    for (const m of activeMessages) {
      for (const c of m.citations || []) {
        map.set(c.uri, c);
      }
    }
    for (const c of liveCitations) {
      map.set(c.uri, c);
    }
    return Array.from(map.values());
  }, [activeMessages, liveCitations]);

  const previewSummaryPoints = useMemo(() => {
    const assistantMsgs = activeMessages.filter((m) => m.role === 'assistant');
    const latest = assistantMsgs[assistantMsgs.length - 1];
    if (!latest) return [];
    const lines = latest.content
      .replace(/```[\s\S]*?```/g, '')
      .split('\n')
      .map((l) => l.replace(/^[-*#\d.\s]+/, '').trim())
      .filter((l) => l.length > 18 && l.length < 180);
    return lines.slice(0, 4);
  }, [activeMessages]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next: UserSettings = {
          ...prev,
          ...patch,
          assistantName: 'ZORA',
          direction: patch.language ? (patch.language === 'ar' ? 'rtl' : 'ltr') : (patch.direction ?? prev.direction),
          updatedAt: new Date().toISOString(),
        };
        void saveSettings(cloudUid, next).catch(() => undefined);
        return next;
      });
    },
    [cloudUid],
  );

  // Clicking New Chat opens a fresh empty conversation and adds it to Recents only after the first message/turn is sent
  const handleNewChat = useCallback(() => {
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: createSafeDocId('conv'),
      userId: cloudUid || 'guest',
      title: t.chat.newChat,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    setDraftConversation(conv);
    setMessagesByConv((prev) => ({ ...prev, [conv.id]: [] }));
    setActiveConversationId(conv.id);
    setActiveSection('chat');
    setChatError(null);
    setLiveCitations([]);
  }, [cloudUid, t.chat.newChat]);

  const handleSelectConversation = useCallback((id: string) => {
    setDraftConversation(null);
    setActiveConversationId(id);
    setActiveSection('chat');
    setChatError(null);
  }, []);

  const handleRenameConversation = useCallback(
    (convId: string, newTitle: string) => {
      const clean = clampText(newTitle.trim() || t.chat.newChat, 160);
      if (draftConversation?.id === convId) {
        setDraftConversation((prev) => (prev ? { ...prev, title: clean } : null));
        return;
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const updated = { ...c, title: clean, updatedAt: new Date().toISOString() };
          void saveConversation(cloudUid, updated).catch(() => undefined);
          return updated;
        }),
      );
    },
    [cloudUid, draftConversation, t.chat.newChat],
  );

  const handleTogglePin = useCallback(
    (convId: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const updated = { ...c, pinned: !c.pinned, updatedAt: new Date().toISOString() };
          void saveConversation(cloudUid, updated).catch(() => undefined);
          return updated;
        }),
      );
    },
    [cloudUid],
  );

  const handleDeleteConversation = useCallback(
    (convId: string) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== convId);
        if (activeConversationId === convId) {
          setActiveConversationId(remaining[0]?.id || '');
        }
        return remaining;
      });
      void deleteConversationRecord(cloudUid, convId).catch(() => undefined);
    },
    [activeConversationId, cloudUid],
  );

  const handleExportConversation = useCallback(
    async (convId: string) => {
      const conv =
        conversations.find((c) => c.id === convId) ||
        (draftConversation?.id === convId ? draftConversation : null);
      if (!conv) return;
      const msgs = messagesByConv[convId] || (await loadMessages(cloudUid, convId).catch(() => []));
      const md = exportConversationAsMarkdown(conv, msgs);
      const slug = conv.title.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_').slice(0, 40) || 'zora-chat';
      downloadTextFile(`${slug}.md`, md, 'text/markdown;charset=utf-8');
    },
    [conversations, draftConversation, messagesByConv, cloudUid],
  );

  const handleStopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const handleSendMessage = useCallback(
    async ({
      text,
      attachments,
      thinkingMode,
      analyzeCode = false,
    }: {
      text: string;
      attachments: AttachmentItem[];
      thinkingMode: boolean;
      useSearch?: boolean;
      analyzeCode?: boolean;
    }) => {
      setChatError(null);
      setLiveCitations([]);

      const targetConv = activeConversation;
      const existingMsgs = messagesByConv[targetConv.id] || [];
      const now = new Date().toISOString();

      const userMsg: ChatMessage = {
        id: createSafeDocId('msg'),
        conversationId: targetConv.id,
        userId: cloudUid || 'guest',
        role: 'user',
        source: 'chat',
        content: text || (attachments.length > 0 ? `[Attached ${attachments.length} file(s)]` : ''),
        attachments: attachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          previewUrl: a.previewUrl,
        })),
        createdAt: now,
      };

      const isFirstRealTitle =
        existingMsgs.length === 0 ||
        targetConv.title === t.chat.newChat ||
        targetConv.title === 'Welcome to ZORA Workspace';
      const derivedTitle = isFirstRealTitle
        ? clampText((text || attachments[0]?.name || targetConv.title).replace(/\s+/g, ' ').trim(), 64)
        : targetConv.title;

      const updatedConv: Conversation = {
        ...targetConv,
        title: derivedTitle,
        lastMessagePreview: clampText(userMsg.content, 160),
        updatedAt: now,
      };

      setDraftConversation(null);
      setConversations((prev) => [updatedConv, ...prev.filter((c) => c.id !== updatedConv.id)]);
      setActiveConversationId(updatedConv.id);
      setMessagesByConv((prev) => ({
        ...prev,
        [updatedConv.id]: [...(prev[updatedConv.id] || []), userMsg],
      }));

      const convSavePromise = saveConversation(cloudUid, updatedConv)
        .then(() => saveMessage(cloudUid, userMsg))
        .catch(() => undefined);

      setIsStreaming(true);
      setStreamingText('');
      setStreamingThought('');
      setStreamingMedia([]);
      setActiveToolStatus(null);

      const controller = new AbortController();
      abortRef.current = controller;

      let accText = '';
      let accThought = '';
      let accCitations: CitationItem[] = [];
      const accMedia: ChatMediaItem[] = [];

      try {
        const resp = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: text,
            history: existingMsgs.slice(-14).map((m) => ({ role: m.role, content: m.content })),
            attachments: attachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              base64: a.base64,
            })),
            thinkingMode,
            useSearch: false,
            analyzeCode: Boolean(analyzeCode),
            personality: settings.personality,
            systemPrompt: settings.systemPrompt,
            language: settings.language,
            memories: sharedMemories,
            userProfile: user?.displayName ? { displayName: user.displayName } : undefined,
            conversationSummary: buildConversationSummary(existingMsgs),
          }),
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`Request failed (${resp.status})`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;

            try {
              const payload = JSON.parse(jsonText) as {
                type?: string;
                text?: string;
                tool?: string;
                citations?: CitationItem[];
                media?: ChatMediaItem;
                error?: string;
              };
              if (payload.type === 'tool_status' && payload.tool) {
                setActiveToolStatus(payload.tool);
              } else if (payload.type === 'chunk' && payload.text) {
                accText += payload.text;
                setStreamingText(accText);
              } else if (payload.type === 'thought' && payload.text) {
                accThought += payload.text;
                setStreamingThought(accThought);
              } else if (
                (payload.type === 'media' || payload.type === 'media_pending' || payload.type === 'media_error') &&
                payload.media
              ) {
                setActiveToolStatus(null);
                accMedia.push(payload.media);
                setStreamingMedia([...accMedia]);
                if (payload.media.status === 'ready') {
                  const projItem: ProjectItem = {
                    id: createSafeDocId('proj'),
                    userId: cloudUid || 'guest',
                    kind: payload.media.kind,
                    title: payload.media.title,
                    prompt: payload.media.prompt,
                    outputSummary: payload.media.summary,
                    mediaUrl: payload.media.url,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  setProjects((prev) => [projItem, ...prev]);
                  void saveProject(cloudUid, projItem).catch(() => undefined);
                }
              } else if (payload.type === 'citations' && Array.isArray(payload.citations)) {
                accCitations = payload.citations;
                setLiveCitations(accCitations);
              } else if (payload.type === 'error' && payload.error) {
                setChatError(payload.error);
              }
            } catch {
              // Ignore partial SSE JSON frame
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setChatError(err instanceof Error ? err.message : 'Unable to reach ZORA.');
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
        setActiveToolStatus(null);

        if (accText.trim() || accMedia.length > 0) {
          const assistantMsg: ChatMessage = {
            id: createSafeDocId('msg'),
            conversationId: updatedConv.id,
            userId: cloudUid || 'guest',
            role: 'assistant',
            source: 'chat',
            content: accText,
            thinkingSummary: accThought || undefined,
            citations: accCitations.length > 0 ? accCitations : undefined,
            media: accMedia.length > 0 ? accMedia : undefined,
            createdAt: new Date().toISOString(),
            feedback: null,
          };

          setMessagesByConv((prev) => ({
            ...prev,
            [updatedConv.id]: [...(prev[updatedConv.id] || []), assistantMsg],
          }));

          const finalizedConv: Conversation = {
            ...updatedConv,
            lastMessagePreview: clampText(
              (accText || accMedia[0]?.title || '').replace(/\s+/g, ' '),
              160,
            ),
            updatedAt: assistantMsg.createdAt,
          };
          setConversations((prev) => [finalizedConv, ...prev.filter((c) => c.id !== finalizedConv.id)]);
          void convSavePromise
            .then(() => saveConversation(cloudUid, finalizedConv))
            .then(() => saveMessage(cloudUid, assistantMsg))
            .catch(() => undefined);
        }

        setStreamingText('');
        setStreamingThought('');
        setStreamingMedia([]);
      }
    },
    [
      activeConversation,
      messagesByConv,
      cloudUid,
      t.chat.newChat,
      settings.personality,
      settings.systemPrompt,
      settings.language,
      sharedMemories,
      user?.displayName,
    ],
  );

  // Anything said in a voice call is saved directly into the active conversation
  const handleSaveCallTurn = useCallback(
    (userText: string, assistantText: string) => {
      const cleanUser = userText.trim();
      const cleanAssistant = assistantText.trim();
      if (!cleanUser && !cleanAssistant) return;

      const targetConv = activeConversation;
      const now = new Date().toISOString();
      const added: ChatMessage[] = [];

      if (cleanUser) {
        added.push({
          id: createSafeDocId('msg'),
          conversationId: targetConv.id,
          userId: cloudUid || 'guest',
          role: 'user',
          source: 'call',
          content: cleanUser,
          hasAudio: true,
          createdAt: now,
        });
      }
      if (cleanAssistant) {
        added.push({
          id: createSafeDocId('msg'),
          conversationId: targetConv.id,
          userId: cloudUid || 'guest',
          role: 'assistant',
          source: 'call',
          content: cleanAssistant,
          hasAudio: true,
          createdAt: new Date(Date.now() + 1).toISOString(),
          feedback: null,
        });
      }

      const nextTitle =
        targetConv.title === t.chat.newChat && cleanUser
          ? clampText(cleanUser, 64)
          : targetConv.title;

      const updatedConv: Conversation = {
        ...targetConv,
        title: nextTitle,
        lastMessagePreview: clampText(cleanAssistant || cleanUser, 160),
        updatedAt: now,
      };

      setDraftConversation(null);
      setConversations((prev) => [updatedConv, ...prev.filter((c) => c.id !== updatedConv.id)]);
      setActiveConversationId(updatedConv.id);
      setMessagesByConv((prev) => ({
        ...prev,
        [updatedConv.id]: [...(prev[updatedConv.id] || []), ...added],
      }));

      void saveConversation(cloudUid, updatedConv)
        .then(async () => {
          for (const m of added) {
            await saveMessage(cloudUid, m);
          }
        })
        .catch(() => undefined);
    },
    [activeConversation, cloudUid, t.chat.newChat],
  );

  const handleRegenerateLast = useCallback(() => {
    const lastUser = [...activeMessages].reverse().find((m) => m.role === 'user');
    if (!lastUser || isStreaming) return;
    void handleSendMessage({
      text: lastUser.content,
      attachments: [],
      thinkingMode: false,
      analyzeCode: false,
    });
  }, [activeMessages, isStreaming, handleSendMessage]);

  const handleMessageFeedback = useCallback(
    (msgId: string, fb: 'up' | 'down') => {
      setMessagesByConv((prev) => {
        const list = prev[activeConversation.id] || [];
        return {
          ...prev,
          [activeConversation.id]: list.map((m) =>
            m.id === msgId ? { ...m, feedback: m.feedback === fb ? null : fb } : m,
          ),
        };
      });
    },
    [activeConversation.id],
  );

  const handleSpeakMessage = useCallback(
    async (text: string, msgId: string) => {
      if (speakingMsgId === msgId) {
        audioRef.current?.pause();
        audioRef.current = null;
        setSpeakingMsgId(null);
        return;
      }
      audioRef.current?.pause();
      setSpeakingMsgId(msgId);
      try {
        const resp = await fetch('/api/audio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voiceName: settings.voiceName || 'Kore',
          }),
        });
        const data = (await resp.json()) as { audioDataUrl?: string; error?: string };
        if (!resp.ok || !data.audioDataUrl) {
          throw new Error(data.error || 'Speech synthesis unavailable');
        }
        const audio = new Audio(data.audioDataUrl);
        audio.playbackRate = clampVoiceSpeed(settings.voiceSpeed);
        audioRef.current = audio;
        audio.onended = () => setSpeakingMsgId(null);
        audio.onerror = () => setSpeakingMsgId(null);
        await audio.play();
      } catch (err) {
        setSpeakingMsgId(null);
        setChatError(err instanceof Error ? err.message : 'TTS playback failed');
      }
    },
    [speakingMsgId, settings.voiceName, settings.voiceSpeed],
  );

  const handleAddMemory = useCallback(
    (title: string, content: string) => {
      const now = new Date().toISOString();
      const item: MemoryItem = {
        id: createSafeDocId('mem'),
        userId: cloudUid || 'guest',
        title,
        content,
        category: 'fact',
        createdAt: now,
        updatedAt: now,
      };
      setMemories((prev) => [item, ...prev]);
      void saveMemory(cloudUid, item).catch(() => undefined);
    },
    [cloudUid],
  );

  const handleDeleteMemory = useCallback(
    (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      void deleteMemory(cloudUid, id).catch(() => undefined);
    },
    [cloudUid],
  );

  const handleExportAllData = useCallback(() => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      settings,
      conversations,
      messagesByConv,
      projects,
      files,
      memories,
    };
    downloadTextFile('zora-workspace-export.json', JSON.stringify(bundle, null, 2), 'application/json');
  }, [settings, conversations, messagesByConv, projects, files, memories]);

  const handleClearLocalData = useCallback(() => {
    clearAllLocalData();
    const seed = createSeedData(cloudUid);
    setSettings({ ...DEFAULT_SETTINGS, userId: cloudUid || 'guest' });
    setDraftConversation(null);
    setConversations(seed.conversations);
    setMessagesByConv(seed.messages);
    setActiveConversationId(seed.conversations[0]?.id || '');
    setProjects(seed.projects);
    setFiles([]);
    setMemories(seed.memories);
  }, [cloudUid]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-[#080B14] text-slate-900 dark:text-slate-100">
      {isOffline && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-1.5 px-4 bg-amber-500/15 border-b border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium"
        >
          <WifiOff className="w-3.5 h-3.5" />
          Offline mode — changes are cached locally and will sync when back online.
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          conversations={conversations}
          activeConversationId={activeConversation.id}
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          onRenameConversation={handleRenameConversation}
          onTogglePin={handleTogglePin}
          onDeleteConversation={handleDeleteConversation}
          userPhotoUrl={user?.photoURL}
          userName={user?.displayName || user?.email}
          t={t}
        />

        <main className="flex-1 min-w-0 h-full flex overflow-hidden relative">
          {loadingWorkspace && conversations.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-sky-500 via-indigo-500 to-purple-500 animate-pulse shadow-lg shadow-sky-500/30" />
                <p className="text-sm text-slate-500 dark:text-slate-400">Loading ZORA...</p>
              </div>
            </div>
          ) : (
            <>
              {activeSection === 'chat' && (
                <>
                  <ChatWorkspace
                    conversation={activeConversation}
                    messages={activeMessages}
                    settings={settings}
                    t={t}
                    isStreaming={isStreaming}
                    streamingText={streamingText}
                    streamingThought={streamingThought}
                    streamingMedia={streamingMedia}
                    activeToolStatus={activeToolStatus}
                    errorMsg={chatError}
                    previewOpen={previewOpen}
                    onTogglePreview={() => setPreviewOpen((p) => !p)}
                    onSendMessage={handleSendMessage}
                    onStopStreaming={handleStopStreaming}
                    onRenameConversation={(title) => handleRenameConversation(activeConversation.id, title)}
                    onTogglePin={(id) => handleTogglePin(id || activeConversation.id)}
                    onExportConversation={(id) => handleExportConversation(id || activeConversation.id)}
                    onMessageFeedback={handleMessageFeedback}
                    onRegenerateLast={handleRegenerateLast}
                    onSpeakMessage={handleSpeakMessage}
                    speakingMsgId={speakingMsgId}
                    onOpenVoiceMode={() => setVoiceOpen(true)}
                  />

                  <PreviewPanel
                    open={previewOpen}
                    onClose={() => setPreviewOpen(false)}
                    codeArtifacts={previewCodeArtifacts}
                    generatedImages={previewGeneratedImages}
                    citations={previewCitations}
                    summaryPoints={previewSummaryPoints}
                    memories={memories}
                    memoryEnabled={settings.memoryEnabled}
                    onAddMemory={handleAddMemory}
                    onDeleteMemory={handleDeleteMemory}
                  />
                </>
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  user={user}
                  settings={settings}
                  memories={memories}
                  t={t}
                  onUpdateSettings={handleUpdateSettings}
                  onAddMemory={handleAddMemory}
                  onDeleteMemory={handleDeleteMemory}
                  onExportAllData={handleExportAllData}
                  onClearLocalData={handleClearLocalData}
                />
              )}
            </>
          )}
        </main>
      </div>

      <VoiceModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        settings={settings}
        memories={sharedMemories}
        conversationSummary={conversationSummary}
        userDisplayName={user?.displayName}
        onSaveCallTurn={handleSaveCallTurn}
        t={t}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ZoraAppContent />
    </ErrorBoundary>
  );
}
