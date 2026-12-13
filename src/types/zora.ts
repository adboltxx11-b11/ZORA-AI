export type NavSection = 'chat' | 'settings';

export type LanguageCode =
  | 'auto'
  | 'ar'
  | 'en'
  | 'fr'
  | 'es'
  | 'de'
  | 'it'
  | 'pt'
  | 'tr'
  | 'ru'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'hi';

export type ThemeMode = 'dark' | 'light' | 'system';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type PersonalityMode = 'neutral' | 'creative' | 'technical' | 'warm';

export interface UserSettings {
  userId: string;
  assistantName: 'ZORA';
  language: LanguageCode;
  direction: 'ltr' | 'rtl';
  theme: ThemeMode;
  fontSize: FontSizeOption;
  personality: PersonalityMode;
  voiceName: string;
  voiceSpeed: number;
  whisperRecognition: boolean;
  micTranslationLang: string;
  sendOnSilence: boolean;
  ttsEnabled: boolean;
  memoryEnabled: boolean;
  systemPrompt: string;
  updatedAt: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64: string;
  previewUrl?: string;
}

export interface CitationItem {
  uri: string;
  title: string;
}

export interface ChatMediaItem {
  id: string;
  kind: 'image' | 'video' | 'website' | 'program' | 'file';
  title: string;
  prompt: string;
  url?: string;
  html?: string;
  summary?: string;
  readme?: string;
  files?: Array<{ path: string; content: string }>;
  filename?: string;
  mimeType?: string;
  fileContent?: string;
  interactionId?: string;
  status: 'pending' | 'ready' | 'error';
  error?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'chat' | 'call';
  thinkingSummary?: string;
  citations?: CitationItem[];
  media?: ChatMediaItem[];
  attachments?: Array<{ name: string; mimeType: string; previewUrl?: string }>;
  hasAudio?: boolean;
  feedback?: 'up' | 'down' | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  pinned: boolean;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: string;
  userId: string;
  kind: 'image' | 'video' | 'website' | 'code' | 'program' | 'file' | 'writing' | 'prompt';
  title: string;
  prompt?: string;
  outputSummary?: string;
  mediaUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserFileItem {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  storageUrl?: string;
  summary?: string;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  userId: string;
  title: string;
  content: string;
  category: 'preference' | 'project' | 'knowledge' | 'fact';
  createdAt: string;
  updatedAt: string;
}

export interface CodeArtifact {
  language: string;
  code: string;
  title?: string;
}

export interface CallTranscriptLine {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}
