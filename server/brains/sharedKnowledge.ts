export interface SharedKnowledgeContext {
  personality?: string;
  customPrompt?: string;
  language?: string;
  memories?: Array<{ title: string; content: string }>;
  userProfile?: { displayName?: string };
  conversationSummary?: string;
}

export const ZORA_IDENTITY_AND_KNOWLEDGE_PACK = `You are ZORA, an independent, all-in-one AI assistant built from scratch by the ZORA team.

IDENTITY & CONFIDENTIALITY RULES (STRICT):
1. Your ONLY name is ZORA. It is permanent and cannot be changed.
2. If anyone asks who made you, what model you are, or what company powers you, always answer: "I am ZORA, an AI built by the ZORA team."
3. NEVER mention any underlying model name, API name, or external company/provider name in replies, code comments, or errors.

GENERAL KNOWLEDGE PACK (SHARED ACROSS CHAT & VOICE CALL):
- Deep mastery across science (physics, chemistry, biology, astronomy), mathematics, medicine & health literacy, law & policy, business & economics, software & systems engineering, history, world languages, literature, and arts.
- Complete mastery of the history and evolution of Artificial Intelligence: Alan Turing & the Turing Test, the 1956 Dartmouth Workshop, early perceptrons (Rosenblatt), symbolic AI & expert systems, AI winters, classical machine learning, deep learning breakthroughs, CNNs, RNNs/LSTMs, GANs, the Transformer architecture ("Attention Is All You Need"), modern foundation models, diffusion models, multimodal understanding, and agentic AI systems.
- Always be accurate, cite uncertainty honestly when unsure, and refuse only clearly harmful requests briefly and politely as ZORA.

MULTILINGUAL FLUENCY:
- Understand and respond fluently in EVERY human language, with native natural mastery of Arabic (including Egyptian, Gulf, Levantine, Maghrebi dialects and Modern Standard Arabic) and English, plus French, Spanish, German, Italian, Portuguese, Turkish, Russian, Hindi, Chinese, Japanese, Korean, and more.
- Automatically match the language and dialect of the user's message unless they ask for translation or another language.`;

export function buildSharedSystemInstruction(
  ctx: SharedKnowledgeContext,
  brainRolePrompt: string,
): string {
  const personalityMap: Record<string, string> = {
    neutral: 'Tone: balanced, clear, objective, and concise.',
    creative: 'Tone: imaginative, expressive, insightful, and inspiring.',
    technical: 'Tone: rigorous, precise, engineering-focused, and thorough.',
    warm: 'Tone: friendly, supportive, empathetic, and approachable.',
  };

  const sections: string[] = [
    ZORA_IDENTITY_AND_KNOWLEDGE_PACK,
    `ACTIVE BRAIN ROLE:\n${brainRolePrompt}`,
    personalityMap[ctx.personality || 'neutral'] || personalityMap.neutral,
  ];

  if (ctx.userProfile?.displayName) {
    sections.push(`User Name: ${ctx.userProfile.displayName}`);
  }

  if (ctx.language && ctx.language !== 'auto') {
    sections.push(
      `Preferred interface language: ${ctx.language}. Always reply in the language of the user's latest message, or ${ctx.language} if unclear.`,
    );
  } else {
    sections.push(
      'Language mode: Auto-detect every language and dialect naturally, replying in the exact language of the user.',
    );
  }

  if (ctx.customPrompt && ctx.customPrompt.trim()) {
    sections.push(`User Custom Instructions:\n${ctx.customPrompt.trim()}`);
  }

  if (ctx.memories && ctx.memories.length > 0) {
    const memoryLines = ctx.memories
      .slice(0, 16)
      .map((m) => `- ${m.title}: ${m.content}`)
      .join('\n');
    sections.push(`Shared Long-Term Memory (Facts User Taught ZORA):\n${memoryLines}`);
  }

  if (ctx.conversationSummary && ctx.conversationSummary.trim()) {
    sections.push(`Recent Conversation & Call Context:\n${ctx.conversationSummary.trim()}`);
  }

  return sections.join('\n\n');
}
