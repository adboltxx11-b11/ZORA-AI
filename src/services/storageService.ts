import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import type {
  ChatMessage,
  Conversation,
  MemoryItem,
  ProjectItem,
  UserFileItem,
  UserSettings,
} from '../types/zora';
import {
  BLUEPRINT_LIMITS,
  clampText,
  createSafeDocId,
  sanitizeSettingsForBlueprint,
} from '../utils/zoraLogic';

const LOCAL_KEYS = {
  settings: 'zora_settings_v1',
  conversations: 'zora_conversations_v1',
  messagesPrefix: 'zora_messages_v1_',
  projects: 'zora_projects_v1',
  files: 'zora_files_v1',
  memories: 'zora_memories_v1',
};

const knownCloudConvs = new Set<string>();
const knownCloudProjects = new Set<string>();
const knownCloudMemories = new Set<string>();

function cloudKey(uid: string, id: string): string {
  return `${uid}:${id}`;
}

export const DEFAULT_SETTINGS: UserSettings = {
  userId: 'guest',
  assistantName: 'ZORA',
  language: 'auto',
  direction: 'ltr',
  theme: 'dark',
  fontSize: 'md',
  personality: 'neutral',
  voiceName: 'Zephyr',
  voiceSpeed: 1,
  whisperRecognition: true,
  micTranslationLang: 'off',
  sendOnSilence: false,
  ttsEnabled: true,
  memoryEnabled: true,
  systemPrompt: '',
  updatedAt: new Date().toISOString(),
};

export function createSeedData(uid?: string | null): {
  conversations: Conversation[];
  messages: Record<string, ChatMessage[]>;
  memories: MemoryItem[];
  projects: ProjectItem[];
} {
  const now = new Date().toISOString();
  const suffix = uid ? uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
  const owner = uid || 'guest';
  const convId = suffix ? `conv_welcome_${suffix}` : 'conv_welcome_zora';
  const msg1Id = suffix ? `msg_welcome_1_${suffix}` : 'msg_welcome_1';
  const msg2Id = suffix ? `msg_welcome_2_${suffix}` : 'msg_welcome_2';
  const memId = suffix ? `mem_seed_1_${suffix}` : 'mem_seed_1';
  const projId = suffix ? `proj_seed_nebula_${suffix}` : 'proj_seed_nebula';

  const conv: Conversation = {
    id: convId,
    userId: owner,
    title: 'Welcome to ZORA Workspace',
    pinned: true,
    lastMessagePreview: 'Ready in every language — write, explain, analyze code, work with files, or talk live.',
    createdAt: now,
    updatedAt: now,
  };
  const msgs: ChatMessage[] = [
    {
      id: msg1Id,
      conversationId: convId,
      userId: owner,
      role: 'assistant',
      source: 'chat',
      content:
        'Welcome to **ZORA**. I am ready to help with deep reasoning, writing and explaining code, analyzing and fixing bugs in any language, file editing, and real-time voice calls in every language.\n\n```typescript\n// Try running or previewing code right inside ZORA\nconst evolve = (idea: string) => `Synthesized: ${idea}`;\nconsole.log(evolve("Natural light gradients"));\n```',
      createdAt: now,
      feedback: null,
    },
    {
      id: msg2Id,
      conversationId: convId,
      userId: owner,
      role: 'user',
      source: 'chat',
      content: 'Thank you for explaining natural gradients and helping me prototype faster.',
      createdAt: now,
    },
  ];
  const memories: MemoryItem[] = [
    {
      id: memId,
      userId: owner,
      title: 'Bilingual Preference',
      content: 'Responds clearly in both Arabic (RTL) and English with concise technical structure.',
      category: 'preference',
      createdAt: now,
      updatedAt: now,
    },
  ];
  const projects: ProjectItem[] = [
    {
      id: projId,
      userId: owner,
      kind: 'image',
      title: 'Quantum Aurora Concept',
      prompt: 'Luminous cosmic aurora waves in deep midnight indigo space',
      mediaUrl: '/src/assets/images/preview_nebula_art_1797173435876.jpg',
      createdAt: now,
      updatedAt: now,
    },
  ];
  return {
    conversations: [conv],
    messages: { [convId]: msgs },
    memories,
    projects,
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota warnings on localStorage
  }
}

export async function loadSettings(uid: string | null): Promise<UserSettings> {
  if (!uid) {
    const local = readLocalJson<UserSettings>(LOCAL_KEYS.settings, DEFAULT_SETTINGS);
    return sanitizeSettingsForBlueprint({ ...DEFAULT_SETTINGS, ...local });
  }
  const path = `settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'settings', uid));
    if (snap.exists()) {
      const data = snap.data();
      return sanitizeSettingsForBlueprint({
        ...DEFAULT_SETTINGS,
        ...data,
        userId: uid,
        updatedAt: toIsoString(data.updatedAt),
      } as UserSettings);
    }
    const local = readLocalJson<UserSettings>(LOCAL_KEYS.settings, { ...DEFAULT_SETTINGS, userId: uid });
    return sanitizeSettingsForBlueprint({ ...local, userId: uid });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSettings(uid: string | null, settings: UserSettings): Promise<UserSettings> {
  const clean = sanitizeSettingsForBlueprint({
    ...settings,
    userId: uid || 'guest',
    updatedAt: new Date().toISOString(),
  });
  writeLocalJson(LOCAL_KEYS.settings, clean);
  if (!uid) return clean;

  const path = `settings/${uid}`;
  try {
    await setDoc(doc(db, 'settings', uid), {
      userId: uid,
      assistantName: 'ZORA',
      language: clean.language,
      direction: clean.direction,
      theme: clean.theme,
      fontSize: clean.fontSize,
      personality: clean.personality,
      voiceName: clean.voiceName,
      voiceSpeed: clean.voiceSpeed,
      whisperRecognition: clean.whisperRecognition,
      micTranslationLang: clean.micTranslationLang,
      sendOnSilence: clean.sendOnSilence,
      ttsEnabled: clean.ttsEnabled,
      memoryEnabled: clean.memoryEnabled,
      systemPrompt: clean.systemPrompt,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserProfile(user: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const refDoc = doc(db, 'users', user.uid);
    const existing = await getDoc(refDoc);
    const basePayload: Record<string, unknown> = {
      displayName: clampText(user.displayName || 'ZORA User', 120),
      updatedAt: serverTimestamp(),
    };
    if (user.email) basePayload.email = clampText(user.email, 254);
    if (user.photoURL) basePayload.photoURL = clampText(user.photoURL, 1000);

    if (existing.exists()) {
      await updateDoc(refDoc, basePayload);
    } else {
      await setDoc(refDoc, {
        ...basePayload,
        uid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadConversations(uid: string | null): Promise<Conversation[]> {
  if (!uid) {
    const existing = readLocalJson<Conversation[] | null>(LOCAL_KEYS.conversations, null);
    if (!existing) {
      const seed = createSeedData();
      writeLocalJson(LOCAL_KEYS.conversations, seed.conversations);
      for (const [cid, msgs] of Object.entries(seed.messages)) {
        writeLocalJson(`${LOCAL_KEYS.messagesPrefix}${cid}`, msgs);
      }
      writeLocalJson(LOCAL_KEYS.memories, seed.memories);
      writeLocalJson(LOCAL_KEYS.projects, seed.projects);
      return seed.conversations;
    }
    return existing;
  }

  const path = 'conversations';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      knownCloudConvs.add(cloudKey(uid, d.id));
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        title: String(data.title),
        pinned: Boolean(data.pinned),
        lastMessagePreview: data.lastMessagePreview ? String(data.lastMessagePreview) : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveConversation(uid: string | null, conv: Conversation): Promise<void> {
  const clean: Conversation = {
    ...conv,
    userId: uid || 'guest',
    title: clampText(conv.title || 'New Chat', BLUEPRINT_LIMITS.titleMaxLength),
    lastMessagePreview: conv.lastMessagePreview
      ? clampText(conv.lastMessagePreview, BLUEPRINT_LIMITS.lastMessagePreviewMaxLength)
      : undefined,
  };

  const local = readLocalJson<Conversation[]>(LOCAL_KEYS.conversations, []);
  const next = [clean, ...local.filter((c) => c.id !== clean.id)];
  writeLocalJson(LOCAL_KEYS.conversations, next);

  if (!uid) return;
  const path = `conversations/${clean.id}`;
  const key = cloudKey(uid, clean.id);
  try {
    const refDoc = doc(db, 'conversations', clean.id);
    if (knownCloudConvs.has(key)) {
      const updatePayload: Record<string, unknown> = {
        title: clean.title,
        pinned: clean.pinned,
        updatedAt: serverTimestamp(),
      };
      if (clean.lastMessagePreview) {
        updatePayload.lastMessagePreview = clean.lastMessagePreview;
      }
      await updateDoc(refDoc, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: clean.id,
        userId: uid,
        title: clean.title,
        pinned: clean.pinned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clean.lastMessagePreview) {
        createPayload.lastMessagePreview = clean.lastMessagePreview;
      }
      await setDoc(refDoc, createPayload);
      knownCloudConvs.add(key);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteConversationRecord(uid: string | null, convId: string): Promise<void> {
  const local = readLocalJson<Conversation[]>(LOCAL_KEYS.conversations, []);
  writeLocalJson(LOCAL_KEYS.conversations, local.filter((c) => c.id !== convId));
  localStorage.removeItem(`${LOCAL_KEYS.messagesPrefix}${convId}`);
  if (!uid) return;

  knownCloudConvs.delete(cloudKey(uid, convId));
  const path = `conversations/${convId}`;
  try {
    await deleteDoc(doc(db, 'conversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadMessages(uid: string | null, conversationId: string): Promise<ChatMessage[]> {
  if (!uid) {
    return readLocalJson<ChatMessage[]>(`${LOCAL_KEYS.messagesPrefix}${conversationId}`, []);
  }
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        conversationId,
        userId: String(data.userId),
        role: data.role === 'user' ? 'user' : 'assistant',
        source: data.source === 'call' ? 'call' : 'chat',
        content: String(data.content || ''),
        thinkingSummary: data.thinkingSummary ? String(data.thinkingSummary) : undefined,
        hasAudio: Boolean(data.hasAudio),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMessage(uid: string | null, msg: ChatMessage): Promise<void> {
  const key = `${LOCAL_KEYS.messagesPrefix}${msg.conversationId}`;
  const local = readLocalJson<ChatMessage[]>(key, []);
  const next = [...local.filter((m) => m.id !== msg.id), msg];
  writeLocalJson(key, next);

  if (!uid) return;
  const path = `conversations/${msg.conversationId}/messages/${msg.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: msg.id,
      conversationId: msg.conversationId,
      userId: uid,
      role: msg.role,
      source: msg.source === 'call' ? 'call' : 'chat',
      content: clampText(msg.content, BLUEPRINT_LIMITS.messageContentMaxLength),
      createdAt: serverTimestamp(),
    };
    if (msg.thinkingSummary) {
      payload.thinkingSummary = clampText(msg.thinkingSummary, BLUEPRINT_LIMITS.thinkingSummaryMaxLength);
    }
    if (typeof msg.hasAudio === 'boolean') {
      payload.hasAudio = msg.hasAudio;
    }
    await setDoc(doc(db, 'conversations', msg.conversationId, 'messages', msg.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadProjects(uid: string | null): Promise<ProjectItem[]> {
  if (!uid) {
    return readLocalJson<ProjectItem[]>(LOCAL_KEYS.projects, []);
  }
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      knownCloudProjects.add(cloudKey(uid, d.id));
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        kind: data.kind,
        title: String(data.title),
        prompt: data.prompt ? String(data.prompt) : undefined,
        outputSummary: data.outputSummary ? String(data.outputSummary) : undefined,
        mediaUrl: data.mediaUrl ? String(data.mediaUrl) : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      } as ProjectItem;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProject(uid: string | null, project: ProjectItem): Promise<ProjectItem> {
  const clean: ProjectItem = {
    ...project,
    id: project.id || createSafeDocId('proj'),
    userId: uid || 'guest',
    title: clampText(project.title || 'Untitled Project', BLUEPRINT_LIMITS.titleMaxLength),
    prompt: project.prompt ? clampText(project.prompt, BLUEPRINT_LIMITS.promptMaxLength) : undefined,
    outputSummary: project.outputSummary
      ? clampText(project.outputSummary, BLUEPRINT_LIMITS.outputSummaryMaxLength)
      : undefined,
    mediaUrl: project.mediaUrl && project.mediaUrl.length <= 2000 ? project.mediaUrl : undefined,
  };

  const local = readLocalJson<ProjectItem[]>(LOCAL_KEYS.projects, []);
  writeLocalJson(LOCAL_KEYS.projects, [clean, ...local.filter((p) => p.id !== clean.id)].slice(0, 30));

  if (!uid) return clean;
  const path = `projects/${clean.id}`;
  const key = cloudKey(uid, clean.id);
  try {
    const refDoc = doc(db, 'projects', clean.id);
    if (knownCloudProjects.has(key)) {
      const updatePayload: Record<string, unknown> = {
        title: clean.title,
        updatedAt: serverTimestamp(),
      };
      if (clean.prompt) updatePayload.prompt = clean.prompt;
      if (clean.outputSummary) updatePayload.outputSummary = clean.outputSummary;
      if (clean.mediaUrl && !clean.mediaUrl.startsWith('data:')) updatePayload.mediaUrl = clean.mediaUrl;
      await updateDoc(refDoc, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: clean.id,
        userId: uid,
        kind: clean.kind,
        title: clean.title,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clean.prompt) createPayload.prompt = clean.prompt;
      if (clean.outputSummary) createPayload.outputSummary = clean.outputSummary;
      if (clean.mediaUrl && !clean.mediaUrl.startsWith('data:')) createPayload.mediaUrl = clean.mediaUrl;
      await setDoc(refDoc, createPayload);
      knownCloudProjects.add(key);
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadBlobToStorage(
  uid: string,
  fileId: string,
  filename: string,
  blob: Blob,
): Promise<string> {
  const storageRef = ref(storage, `users/${uid}/${fileId}_${filename}`);
  await uploadBytes(storageRef, blob);
  return getDownloadURL(storageRef);
}

export async function loadFiles(uid: string | null): Promise<UserFileItem[]> {
  if (!uid) {
    return readLocalJson<UserFileItem[]>(LOCAL_KEYS.files, []);
  }
  const path = 'files';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        name: String(data.name),
        mimeType: String(data.mimeType),
        size: Number(data.size),
        storageUrl: data.storageUrl ? String(data.storageUrl) : undefined,
        summary: data.summary ? String(data.summary) : undefined,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFileRecord(uid: string | null, item: UserFileItem): Promise<UserFileItem> {
  const clean: UserFileItem = {
    ...item,
    id: item.id || createSafeDocId('file'),
    userId: uid || 'guest',
    name: clampText(item.name, BLUEPRINT_LIMITS.fileNameMaxLength),
    summary: item.summary ? clampText(item.summary, 8000) : undefined,
  };
  const local = readLocalJson<UserFileItem[]>(LOCAL_KEYS.files, []);
  writeLocalJson(LOCAL_KEYS.files, [clean, ...local.filter((f) => f.id !== clean.id)].slice(0, 40));

  if (!uid) return clean;
  const path = `files/${clean.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: clean.id,
      userId: uid,
      name: clean.name,
      mimeType: clampText(clean.mimeType, 128),
      size: clean.size,
      createdAt: serverTimestamp(),
    };
    if (clean.storageUrl) payload.storageUrl = clampText(clean.storageUrl, 2000);
    if (clean.summary) payload.summary = clean.summary;
    await setDoc(doc(db, 'files', clean.id), payload);
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFileRecord(uid: string | null, fileId: string): Promise<void> {
  const local = readLocalJson<UserFileItem[]>(LOCAL_KEYS.files, []);
  writeLocalJson(LOCAL_KEYS.files, local.filter((f) => f.id !== fileId));
  if (!uid) return;
  const path = `files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadMemories(uid: string | null): Promise<MemoryItem[]> {
  if (!uid) {
    return readLocalJson<MemoryItem[]>(LOCAL_KEYS.memories, []);
  }
  const path = 'memories';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      knownCloudMemories.add(cloudKey(uid, d.id));
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        title: String(data.title),
        content: String(data.content),
        category: data.category || 'fact',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      } as MemoryItem;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMemory(uid: string | null, item: MemoryItem): Promise<MemoryItem> {
  const clean: MemoryItem = {
    ...item,
    id: item.id || createSafeDocId('mem'),
    userId: uid || 'guest',
    title: clampText(item.title, BLUEPRINT_LIMITS.titleMaxLength),
    content: clampText(item.content, BLUEPRINT_LIMITS.memoryContentMaxLength),
  };
  const local = readLocalJson<MemoryItem[]>(LOCAL_KEYS.memories, []);
  writeLocalJson(LOCAL_KEYS.memories, [clean, ...local.filter((m) => m.id !== clean.id)]);

  if (!uid) return clean;
  const path = `memories/${clean.id}`;
  const key = cloudKey(uid, clean.id);
  try {
    const refDoc = doc(db, 'memories', clean.id);
    if (knownCloudMemories.has(key)) {
      await updateDoc(refDoc, {
        title: clean.title,
        content: clean.content,
        category: clean.category,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        id: clean.id,
        userId: uid,
        title: clean.title,
        content: clean.content,
        category: clean.category,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownCloudMemories.add(key);
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMemory(uid: string | null, memoryId: string): Promise<void> {
  const local = readLocalJson<MemoryItem[]>(LOCAL_KEYS.memories, []);
  writeLocalJson(LOCAL_KEYS.memories, local.filter((m) => m.id !== memoryId));
  if (!uid) return;
  knownCloudMemories.delete(cloudKey(uid, memoryId));
  const path = `memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function clearAllLocalData(): void {
  Object.values(LOCAL_KEYS).forEach((k) => {
    if (k.endsWith('_')) {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(k)) localStorage.removeItem(key);
      }
    } else {
      localStorage.removeItem(k);
    }
  });
}
