import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationSummary,
  clampText,
  clampVoiceSpeed,
  containsArabicText,
  createSafeDocId,
  exportConversationAsMarkdown,
  extractCodeArtifacts,
  filterAndSortConversations,
  formatFileSize,
  isValidDocId,
  mergeDictationTranscript,
  resolveSpeechLocale,
  sanitizeSettingsForBlueprint,
} from './zoraLogic';
import type { ChatMessage, Conversation, UserSettings } from '../types/zora';

test('isValidDocId enforces pattern and length bounds', () => {
  assert.equal(isValidDocId('conv_123-abc'), true);
  assert.equal(isValidDocId(''), false);
  assert.equal(isValidDocId('bad/id'), false);
  assert.equal(isValidDocId('a'.repeat(129)), false);
});

test('createSafeDocId generates blueprint-compliant IDs', () => {
  const id = createSafeDocId('msg');
  assert.equal(id.startsWith('msg_'), true);
  assert.equal(isValidDocId(id), true);
});

test('extractCodeArtifacts parses multiple fenced code blocks', () => {
  const md = 'Intro\n```ts\nconst x = 1;\n```\nMid\n```python\nprint("hi")\n```';
  const artifacts = extractCodeArtifacts(md);
  assert.equal(artifacts.length, 2);
  assert.equal(artifacts[0].language, 'ts');
  assert.equal(artifacts[1].language, 'python');
});

test('filterAndSortConversations prioritizes pinned items then newest updatedAt', () => {
  const convs: Conversation[] = [
    { id: '1', userId: 'u', title: 'Old Pinned', pinned: true, createdAt: '2026-01-01', updatedAt: '2026-01-01T00:00:00Z' },
    { id: '2', userId: 'u', title: 'New Normal', pinned: false, createdAt: '2026-01-02', updatedAt: '2026-01-05T00:00:00Z' },
    { id: '3', userId: 'u', title: 'Newer Pinned', pinned: true, createdAt: '2026-01-03', updatedAt: '2026-01-03T00:00:00Z' },
  ];
  const sorted = filterAndSortConversations(convs, '');
  assert.deepEqual(sorted.map((c) => c.id), ['3', '1', '2']);
  assert.equal(filterAndSortConversations(convs, 'normal').length, 1);
});

test('sanitizeSettingsForBlueprint locks name to ZORA, enforces RTL for Arabic, clamps voice speed, and disables sendOnSilence', () => {
  const raw = {
    userId: 'u1',
    assistantName: 'CustomBotName' as 'ZORA',
    language: 'ar' as const,
    direction: 'ltr' as const,
    theme: 'dark' as const,
    fontSize: 'md' as const,
    personality: 'neutral' as const,
    voiceName: 'Zephyr',
    voiceSpeed: 5,
    whisperRecognition: true,
    micTranslationLang: 'en',
    sendOnSilence: true,
    ttsEnabled: true,
    memoryEnabled: true,
    systemPrompt: 'hello',
    updatedAt: '2026-01-01',
  } satisfies UserSettings;
  const clean = sanitizeSettingsForBlueprint(raw);
  assert.equal(clean.assistantName, 'ZORA');
  assert.equal(clean.direction, 'rtl');
  assert.equal(clean.voiceSpeed, 1.5);
  assert.equal(clean.sendOnSilence, false);
  assert.equal(clampVoiceSpeed(0.2), 0.75);
});

test('mergeDictationTranscript appends cleanly when tapping mic again after edits', () => {
  assert.equal(mergeDictationTranscript('', 'أهلا زورا'), 'أهلا زورا');
  assert.equal(mergeDictationTranscript('ازيك يا', 'زورا النهارده'), 'ازيك يا زورا النهارده');
  assert.equal(mergeDictationTranscript('Edited text', ''), 'Edited text');
});

test('resolveSpeechLocale prioritizes Egyptian Arabic and maps multiple languages', () => {
  assert.equal(resolveSpeechLocale('ar'), 'ar-EG');
  assert.equal(resolveSpeechLocale('fr'), 'fr-FR');
  assert.equal(resolveSpeechLocale('ja'), 'ja-JP');
  assert.equal(resolveSpeechLocale('auto', 'ar-SA'), 'ar-EG');
  assert.equal(resolveSpeechLocale('auto', 'es-MX'), 'es-MX');
});

test('exportConversationAsMarkdown and buildConversationSummary omit internal models and tag call turns', () => {
  const conv: Conversation = {
    id: 'c1',
    userId: 'u1',
    title: 'Physics Chat',
    pinned: false,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  const msgs: ChatMessage[] = [
    { id: 'm1', conversationId: 'c1', userId: 'u1', role: 'user', source: 'call', content: 'Hi ZORA', createdAt: '2026-01-01' },
    { id: 'm2', conversationId: 'c1', userId: 'u1', role: 'assistant', source: 'call', content: 'Hello!', createdAt: '2026-01-01' },
  ];
  const md = exportConversationAsMarkdown(conv, msgs);
  assert.equal(md.includes('# Physics Chat'), true);
  assert.equal(md.includes('### ZORA (Voice Call)'), true);
  assert.equal(md.includes('gemini'), false);

  const summary = buildConversationSummary(msgs);
  assert.equal(summary.includes('[Call] User: Hi ZORA'), true);
  assert.equal(summary.includes('[Call] ZORA: Hello!'), true);
});

test('formatFileSize, clampText, and containsArabicText behave deterministically', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(clampText('abcdef', 3), 'abc');
  assert.equal(containsArabicText('مرحبا ZORA'), true);
  assert.equal(containsArabicText('Hello ZORA'), false);
});
