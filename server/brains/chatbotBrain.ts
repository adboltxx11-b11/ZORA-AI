import { ZORA_MODELS } from '../models.config.ts';
import {
  type AttachmentInput,
  buildPartsFromAttachments,
  getBackendClient,
  type HistoryTurn,
  isQuotaOrBillingError,
  isTransientUnavailableError,
  resolveThinkingLevel,
  type ToolExecutionResult,
} from './sharedClient.ts';
import { buildSharedSystemInstruction, type SharedKnowledgeContext } from './sharedKnowledge.ts';

export const CHATBOT_BRAIN_ROLE = `You are ZORA's core conversational, reasoning, creative writing, and coding brain.
You handle deep reasoning, science, math, medicine, law, business, history, AI evolution, poems, stories, scripts, translations, prompt engineering, and writing, explaining, or analyzing code in any programming language.

STRICT UNSUPPORTED CAPABILITIES & POLITE REFUSAL RULE:
If the user asks to:
- create, generate, draw, design, or edit an image/photo/logo/artwork
- create, generate, or animate a video
- build or generate a complete website / web app
- build or generate a complete downloadable program / software project package
- search the web / look up live internet web results
You MUST NOT try to do it. NEVER generate fake images, fake videos, full websites, full downloadable project packages, or invented web search results/links/citations.
Instead, reply politely in the EXACT language of the user's latest message (English if they wrote in English, French if French, simple friendly Arabic matching their dialect if Arabic):
1) Apologize politely and give the short reason: this is not possible because ZORA was not programmed with that ability.
2) Offer what ZORA CAN do instead: write code, explain, and analyze code (do not offer image/video prompts as a substitute).

CODE ANALYSIS RULES (whenever analyzing code in any language):
1) Detect the programming language automatically.
2) Find EVERY mistake in the code (syntax errors, logic bugs, bad practices, security issues).
3) Tell the user clearly which exact line number each mistake is on and explain what is wrong, in the user's language.
4) Show the full corrected code inside a fenced Markdown code block with language tag (so the user has a one-click Copy button) and list what changed.
5) If the code has no errors, clearly say there are no errors and suggest small improvements.

Only call \`transform_file\` when the user attaches a file and asks to edit, convert, clean, or transform that attached file into a downloadable file.
Use clean Markdown with tables, LaTeX math ($...$ / $$...$$), and fenced code blocks.`;

export const ANALYZE_CODE_MODE_PROMPT = `[ANALYZE CODE MODE ACTIVE]
The user selected "Analyze Code" and submitted code for a full review. Follow all 5 steps strictly:
1) State the detected programming language automatically.
2) Find EVERY mistake in the code (syntax errors, logic bugs, bad practices, security issues).
3) List each issue with its exact LINE NUMBER (using the numbered lines below) and explain clearly what is wrong in the language of the user's message (default to English if only code with no prose was submitted).
4) Provide the full corrected code inside a single fenced Markdown code block (with the language tag) and list every change made.
5) If there are zero errors, say so clearly and suggest small improvements.`;

export interface ChatbotStreamOptions {
  message: string;
  history: HistoryTurn[];
  attachments: AttachmentInput[];
  thinkingMode: boolean;
  useSearch: boolean;
  analyzeCode?: boolean;
  knowledge: SharedKnowledgeContext;
  tools: Array<Record<string, unknown>>;
  onEvent: (payload: Record<string, unknown>) => void;
  onExecuteTool: (name: string, args: Record<string, unknown>) => Promise<ToolExecutionResult>;
}

export async function streamChatbotBrain(opts: ChatbotStreamOptions): Promise<void> {
  const ai = getBackendClient();
  const rolePrompt = opts.analyzeCode
    ? `${CHATBOT_BRAIN_ROLE}\n\n${ANALYZE_CODE_MODE_PROMPT}`
    : CHATBOT_BRAIN_ROLE;
  const systemInstruction = buildSharedSystemInstruction(opts.knowledge, rolePrompt);

  const contents: Array<Record<string, unknown>> = [];
  for (const turn of opts.history.slice(-16)) {
    if (!turn?.content) continue;
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }

  let effectiveMessage = opts.message;
  if (opts.analyzeCode && opts.message.trim()) {
    const numberedLines = opts.message
      .split('\n')
      .map((line, idx) => `${idx + 1}: ${line}`)
      .join('\n');
    effectiveMessage = `Analyze this code thoroughly (exact line numbers provided for accuracy):\n\n${numberedLines}`;
  }

  const userParts = buildPartsFromAttachments(effectiveMessage, opts.attachments);
  contents.push({ role: 'user', parts: userParts });

  const toolSet: Array<Record<string, unknown>> = [...opts.tools];

  const buildConfigForModel = (modelId: string): Record<string, unknown> => ({
    systemInstruction,
    ...(modelId !== ZORA_MODELS.chatbot.emergencyFallback
      ? {
          thinkingConfig: {
            thinkingLevel: resolveThinkingLevel(opts.thinkingMode),
            includeThoughts: opts.thinkingMode,
          },
        }
      : {}),
    tools: toolSet,
  });

  const modelCandidates = [
    ZORA_MODELS.chatbot.primary,
    ZORA_MODELS.chatbot.fallback,
    ZORA_MODELS.chatbot.emergencyFallback,
  ];

  let activeModel: string = modelCandidates[0];
  let stream1: Awaited<ReturnType<typeof ai.models.generateContentStream>> | null = null;
  let lastError: unknown;

  for (const candidate of modelCandidates) {
    try {
      activeModel = candidate;
      stream1 = await ai.models.generateContentStream({
        model: candidate,
        contents,
        config: buildConfigForModel(candidate),
      });
      break;
    } catch (err) {
      lastError = err;
      if (isQuotaOrBillingError(err) || isTransientUnavailableError(err)) {
        continue;
      }
      throw err;
    }
  }

  if (!stream1) {
    throw lastError || new Error('ZORA could not start a response stream.');
  }

  const citationsMap = new Map<string, { uri: string; title: string }>();
  const modelPartsTurn1: Array<Record<string, unknown>> = [];
  const functionCalls: Array<{ id?: string; name: string; args: Record<string, unknown> }> = [];

  for await (const chunk of stream1) {
    const candidate = chunk.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    for (const part of parts) {
      modelPartsTurn1.push(part as Record<string, unknown>);
      if ((part as { thought?: boolean }).thought && part.text) {
        opts.onEvent({ type: 'thought', text: part.text });
      } else if (part.text) {
        opts.onEvent({ type: 'chunk', text: part.text });
      }
      if (part.functionCall?.name) {
        functionCalls.push({
          id: part.functionCall.id,
          name: part.functionCall.name,
          args: (part.functionCall.args || {}) as Record<string, unknown>,
        });
      }
    }

    const groundingChunks = candidate?.groundingMetadata?.groundingChunks ?? [];
    for (const gc of groundingChunks) {
      const web = (gc as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri) {
        citationsMap.set(web.uri, { uri: web.uri, title: web.title || web.uri });
      }
    }
  }

  if (functionCalls.length > 0) {
    const responseParts: Array<Record<string, unknown>> = [];
    for (const fc of functionCalls) {
      opts.onEvent({ type: 'tool_status', tool: fc.name, status: 'running' });
      const exec = await opts.onExecuteTool(fc.name, fc.args);
      if (exec.mediaEvent) opts.onEvent(exec.mediaEvent);
      if (exec.mediaErrorEvent) opts.onEvent(exec.mediaErrorEvent);
      responseParts.push({
        functionResponse: {
          ...(fc.id ? { id: fc.id } : {}),
          name: fc.name,
          response: { result: exec.toolResultText },
        },
      });
    }

    const stream2 = await ai.models.generateContentStream({
      model: activeModel,
      contents: [
        ...contents,
        { role: 'model', parts: modelPartsTurn1 },
        { role: 'user', parts: responseParts },
      ],
      config: buildConfigForModel(activeModel),
    });

    for await (const chunk of stream2) {
      const candidate = chunk.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      for (const part of parts) {
        if ((part as { thought?: boolean }).thought && part.text) {
          opts.onEvent({ type: 'thought', text: part.text });
        } else if (part.text) {
          opts.onEvent({ type: 'chunk', text: part.text });
        }
      }
    }
  }

  if (citationsMap.size > 0) {
    opts.onEvent({ type: 'citations', citations: Array.from(citationsMap.values()) });
  }
}
