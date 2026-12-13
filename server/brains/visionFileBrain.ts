import { Type } from '@google/genai';
import { ZORA_MODELS } from '../models.config.ts';
import {
  type AttachmentInput,
  buildPartsFromAttachments,
  extractSafeJsonObject,
  getBackendClient,
} from './sharedClient.ts';

export async function runVisionFileBrain(params: {
  instruction: string;
  attachments: AttachmentInput[];
  transformToDownload?: boolean;
  outputFilename?: string;
}): Promise<{
  summary: string;
  transformedContent?: string;
  suggestedFilename?: string;
  mimeType?: string;
}> {
  const ai = getBackendClient();
  const { instruction, attachments, transformToDownload = false, outputFilename = 'edited-file.txt' } = params;

  const parts = buildPartsFromAttachments(
    transformToDownload
      ? `${instruction}\n\nAnalyze the file(s) and return BOTH a concise summary AND the complete modified/transformed file content ready for download.`
      : instruction,
    attachments,
  );

  if (transformToDownload) {
    const response = await ai.models.generateContent({
      model: ZORA_MODELS.visionFile.primary,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            transformedContent: { type: Type.STRING },
            suggestedFilename: { type: Type.STRING },
            mimeType: { type: Type.STRING },
          },
          required: ['summary', 'transformedContent', 'suggestedFilename'],
        },
      },
    });
    const parsed = extractSafeJsonObject(response.text || '{}');
    return {
      summary: String(parsed.summary || ''),
      transformedContent: String(parsed.transformedContent || ''),
      suggestedFilename: String(parsed.suggestedFilename || outputFilename),
      mimeType: String(parsed.mimeType || 'text/plain;charset=utf-8'),
    };
  }

  const response = await ai.models.generateContent({
    model: ZORA_MODELS.visionFile.primary,
    contents: { parts },
  });
  return { summary: response.text || '' };
}
