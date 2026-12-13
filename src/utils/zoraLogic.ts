import type {
  ChatMessage,
  CodeArtifact,
  Conversation,
  LanguageCode,
  MemoryItem,
  UserSettings,
} from '../types/zora';

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  assistantNameMaxLength: 40,
  titleMaxLength: 160,
  messageContentMaxLength: 60000,
  thinkingSummaryMaxLength: 10000,
  lastMessagePreviewMaxLength: 300,
  promptMaxLength: 4000,
  outputSummaryMaxLength: 30000,
  memoryContentMaxLength: 2000,
  systemPromptMaxLength: 2000,
  fileNameMaxLength: 255,
} as const;

export const DOC_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function isValidDocId(id: string): boolean {
  return id.length >= 1 && id.length <= BLUEPRINT_LIMITS.idMaxLength && DOC_ID_PATTERN.test(id);
}

export function createSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export function clampText(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : value.slice(0, maxLength);
}

export function clampVoiceSpeed(speed?: number): number {
  if (typeof speed !== 'number' || !Number.isFinite(speed)) return 1;
  return Math.min(1.5, Math.max(0.75, Math.round(speed * 100) / 100));
}

export function resolveSpeechLocale(lang: LanguageCode, browserLang?: string): string {
  const map: Record<Exclude<LanguageCode, 'auto'>, string> = {
    ar: 'ar-EG',
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es-ES',
    de: 'de-DE',
    it: 'it-IT',
    pt: 'pt-BR',
    tr: 'tr-TR',
    ru: 'ru-RU',
    zh: 'zh-CN',
    ja: 'ja-JP',
    ko: 'ko-KR',
    hi: 'hi-IN',
  };
  if (lang !== 'auto') return map[lang] || 'en-US';
  if (browserLang && browserLang.toLowerCase().startsWith('ar')) return 'ar-EG';
  if (browserLang && browserLang.trim()) return browserLang;
  return 'ar-EG';
}

export function sanitizeSettingsForBlueprint(settings: UserSettings): UserSettings {
  return {
    ...settings,
    assistantName: 'ZORA',
    voiceSpeed: clampVoiceSpeed(settings.voiceSpeed),
    micTranslationLang: settings.micTranslationLang || 'off',
    sendOnSilence: false,
    systemPrompt: clampText(settings.systemPrompt || '', BLUEPRINT_LIMITS.systemPromptMaxLength),
    direction: settings.language === 'ar' ? 'rtl' : settings.direction,
  };
}

export function mergeDictationTranscript(existingInput: string, spokenTranscript: string): string {
  const cleanSpoken = spokenTranscript.trim();
  const cleanExisting = existingInput.trimEnd();
  if (!cleanSpoken) return existingInput;
  if (!cleanExisting) return cleanSpoken;
  return `${cleanExisting} ${cleanSpoken}`;
}

export function extractCodeArtifacts(markdown: string): CodeArtifact[] {
  const artifacts: CodeArtifact[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const language = (match[1] || 'text').toLowerCase();
    const code = match[2].trim();
    if (code.length > 0) {
      artifacts.push({ language, code });
    }
  }
  return artifacts;
}

export function filterAndSortConversations(
  conversations: Conversation[],
  searchQuery: string,
): Conversation[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? conversations.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          (c.lastMessagePreview || '').toLowerCase().includes(q),
      )
    : conversations;

  return [...filtered].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function exportConversationAsMarkdown(
  conversation: Conversation,
  messages: ChatMessage[],
): string {
  const header = `# ${conversation.title}\n\n- Assistant: ZORA\n- Updated: ${conversation.updatedAt}\n\n---\n\n`;
  const body = messages
    .map((m) => {
      const speaker = m.role === 'user' ? 'User' : 'ZORA';
      const tag = m.source === 'call' ? ' (Voice Call)' : '';
      return `### ${speaker}${tag}\n\n${m.content}\n`;
    })
    .join('\n');
  return header + body;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function containsArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function buildMemorySummaryContext(
  memories: MemoryItem[],
  enabled: boolean,
): Array<{ title: string; content: string }> {
  if (!enabled) return [];
  return memories.slice(0, 12).map((m) => ({
    title: clampText(m.title, BLUEPRINT_LIMITS.titleMaxLength),
    content: clampText(m.content, BLUEPRINT_LIMITS.memoryContentMaxLength),
  }));
}

export function buildConversationSummary(messages: ChatMessage[], maxTurns = 8): string {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  return messages
    .slice(-maxTurns)
    .map((m) => {
      const speaker = m.role === 'user' ? 'User' : 'ZORA';
      const channel = m.source === 'call' ? '[Call]' : '[Chat]';
      return `${channel} ${speaker}: ${clampText(m.content.replace(/\s+/g, ' ').trim(), 240)}`;
    })
    .join('\n');
}
