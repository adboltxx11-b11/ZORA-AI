import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface AttachmentInput {
  name: string;
  mimeType: string;
  base64: string;
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolExecutionResult {
  toolResultText: string;
  mediaEvent?: Record<string, unknown>;
  mediaErrorEvent?: Record<string, unknown>;
}

function getBackendCredential(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.trim()) {
    throw new Error('ZORA_CREDENTIAL_MISSING');
  }
  return key.trim();
}

let cachedClient: GoogleGenAI | null = null;
let cachedV1BetaClient: GoogleGenAI | null = null;

export function hasBackendCredential(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() && key !== 'MY_GEMINI_API_KEY');
}

export function getBackendClient(): GoogleGenAI {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: getBackendCredential(),
      httpOptions: {
        headers: {
          'User-Agent': 'zora-backend',
        },
      },
    });
  }
  return cachedClient;
}

export function getV1BetaBackendClient(): GoogleGenAI {
  if (!cachedV1BetaClient) {
    cachedV1BetaClient = new GoogleGenAI({
      apiKey: getBackendCredential(),
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 300_000,
        headers: {
          'User-Agent': 'zora-backend',
        },
      },
    });
  }
  return cachedV1BetaClient;
}

export function resolveThinkingLevel(deepThinking: boolean): ThinkingLevel {
  return deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW;
}

export function buildPartsFromAttachments(prompt: string, attachments?: AttachmentInput[]) {
  const parts: Array<Record<string, unknown>> = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments) {
      if (!att?.base64 || !att?.mimeType) continue;
      if (
        att.mimeType.startsWith('text/') ||
        att.mimeType === 'application/json' ||
        att.mimeType === 'application/javascript' ||
        att.mimeType === 'application/xml' ||
        att.name.endsWith('.csv') ||
        att.name.endsWith('.md') ||
        att.name.endsWith('.ts') ||
        att.name.endsWith('.tsx') ||
        att.name.endsWith('.js') ||
        att.name.endsWith('.py') ||
        att.name.endsWith('.html') ||
        att.name.endsWith('.css')
      ) {
        const decoded = Buffer.from(att.base64, 'base64').toString('utf-8').slice(0, 60000);
        parts.push({ text: `\n[Attached File: ${att.name} (${att.mimeType})]\n${decoded}\n` });
      } else {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64,
          },
        });
      }
    }
  }
  if (prompt.trim()) {
    parts.push({ text: prompt });
  }
  return parts;
}

export function extractSafeJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const match = trimmed.match(/```json\s*([\s\S]*?)```/i) || trimmed.match(/(\{[\s\S]*\})/);
    if (match?.[1]) {
      return JSON.parse(match[1].trim()) as Record<string, unknown>;
    }
    throw new Error('ZORA could not parse structured output.');
  }
}

export function isQuotaOrBillingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('limit: 0');
}

export function isTransientUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
}

/**
 * Formats errors into friendly ZORA-branded messages without revealing any model,
 * provider, SDK, or API key names to the client.
 */
export function formatZoraError(err: unknown, context: 'chat' | 'image' | 'video' | 'code' | 'file' | 'audio' | 'call' = 'chat'): {
  status: number;
  message: string;
  code: string;
} {
  let msg = err instanceof Error ? err.message : String(err);
  try {
    const outer = JSON.parse(msg) as { error?: { message?: string } };
    if (outer?.error?.message) {
      msg = outer.error.message;
      try {
        const inner = JSON.parse(msg) as { error?: { message?: string } };
        if (inner?.error?.message) msg = inner.error.message;
      } catch {
        // ignore inner parse
      }
    }
  } catch {
    // plain message
  }

  if (msg.includes('ZORA_CREDENTIAL_MISSING') || msg.includes('API_KEY')) {
    return {
      status: 400,
      message: 'ZORA AI service is not activated yet. Please configure the service secret in project settings.',
      code: 'SERVICE_NOT_CONFIGURED',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'ZORA could not authorize this request. Please verify workspace permissions and try again.',
      code: 'ACCESS_DENIED',
    };
  }
  if (isTransientUnavailableError(msg)) {
    return {
      status: 503,
      message: 'ZORA is experiencing high demand right now. Please try again in a few seconds.',
      code: 'TEMPORARILY_BUSY',
    };
  }
  if (isQuotaOrBillingError(msg)) {
    if (context === 'image' || context === 'video') {
      return {
        status: 429,
        message:
          context === 'image'
            ? 'ZORA Image Studio requires an active media plan on your project key before generating images.'
            : 'ZORA Video Studio requires an active media plan on your project key before generating videos.',
        code: 'MEDIA_PLAN_REQUIRED',
      };
    }
    return {
      status: 429,
      message: 'ZORA reached the current request limit. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    };
  }

  // Scrub any accidental model/provider mentions before returning to UI
  const scrubbed = msg
    .replace(/gemini[^\s,.)]*/gi, 'ZORA engine')
    .replace(/google[^\s,.)]*/gi, 'ZORA platform')
    .replace(/anthropic|claude/gi, 'ZORA')
    .replace(/veo[^\s,.)]*/gi, 'ZORA Video Studio')
    .replace(/nano\s*banana[^\s,.)]*/gi, 'ZORA Image Studio')
    .replace(/GEMINI_API_KEY|ANTHROPIC_API_KEY/gi, 'service secret');

  return {
    status: 500,
    message: scrubbed || 'ZORA encountered an unexpected issue. Please try again.',
    code: 'INTERNAL_ERROR',
  };
}
