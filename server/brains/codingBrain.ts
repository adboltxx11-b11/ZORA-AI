import { Type } from '@google/genai';
import { ZORA_MODELS } from '../models.config.ts';
import {
  extractSafeJsonObject,
  getBackendClient,
  isQuotaOrBillingError,
  isTransientUnavailableError,
  resolveThinkingLevel,
} from './sharedClient.ts';

async function generateWithCodingModel<T>(
  contents: string,
  schema: Record<string, unknown>,
  deepThinking = false,
): Promise<T> {
  const ai = getBackendClient();
  const candidates = [ZORA_MODELS.coding.primary, ZORA_MODELS.coding.fallback];

  let lastErr: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          thinkingConfig: {
            thinkingLevel: resolveThinkingLevel(deepThinking),
          },
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      });
      return extractSafeJsonObject(response.text || '{}') as T;
    } catch (err) {
      lastErr = err;
      if (isQuotaOrBillingError(err) || isTransientUnavailableError(err)) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function runWebsiteCodingBrain(params: {
  prompt: string;
  title?: string;
  language?: string;
}): Promise<{ title: string; summary: string; html: string }> {
  const spec = `You are ZORA's dedicated Coding & Web Architecture Brain.
Create a complete, responsive, production-quality, visually polished single-file HTML5 website for this request: "${params.prompt}".
Requirements:
- Return JSON ONLY with keys: "title" (string), "summary" (short 1-2 sentence summary in the user's language), and "html" (complete standalone <!doctype html> document with embedded <style> and interactive <script>, responsive across mobile and desktop, using dir="rtl" and Arabic typography if the request is Arabic or RTL).
- Keep the code clean, modern, and concise (~120-200 lines) with crisp SVG/CSS visuals and zero broken external images.
- Never mention any external model or AI provider in comments or copy.`;

  const parsed = await generateWithCodingModel<{ title?: string; summary?: string; html?: string }>(spec, {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      summary: { type: Type.STRING },
      html: { type: Type.STRING },
    },
    required: ['title', 'summary', 'html'],
  });

  return {
    title: String(parsed.title || params.title || 'Generated Website'),
    summary: String(parsed.summary || 'Responsive website ready for preview and download.'),
    html: String(parsed.html || ''),
  };
}

export async function runProgramCodingBrain(params: {
  prompt: string;
  language?: string;
}): Promise<{
  title: string;
  description: string;
  readme: string;
  files: Array<{ path: string; content: string }>;
}> {
  const spec = `You are ZORA's dedicated Software Engineering Brain.
Generate a complete, ready-to-install software project for: "${params.prompt}".
Requirements:
- Include a clear README.md with setup and run instructions, package/config files, an install or start script, and clean modular source files.
- Return valid JSON ONLY with keys: "title", "description", "readme", and "files" (array of { "path", "content" }).
- Match the explanation language of the request (${params.language || 'auto'}) while keeping source identifiers clean.`;

  const parsed = await generateWithCodingModel<{
    title?: string;
    description?: string;
    readme?: string;
    files?: Array<{ path: string; content: string }>;
  }>(
    spec,
    {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        readme: { type: Type.STRING },
        files: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              path: { type: Type.STRING },
              content: { type: Type.STRING },
            },
            required: ['path', 'content'],
          },
        },
      },
      required: ['title', 'description', 'readme', 'files'],
    },
    false,
  );

  return {
    title: String(parsed.title || 'ZORA Project'),
    description: String(parsed.description || 'Complete downloadable software project.'),
    readme: String(parsed.readme || '# Project README\nRun according to included config.'),
    files: Array.isArray(parsed.files) ? parsed.files : [],
  };
}
