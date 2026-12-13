import { ZORA_MODELS } from '../models.config.ts';
import { getV1BetaBackendClient } from './sharedClient.ts';

export interface VideoBrainRequest {
  prompt: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
  resolution?: '360p' | '720p' | '1080p';
  nativeAudio?: boolean;
  sourceImage?: { base64: string; mimeType: string };
}

export async function runVideoBrain(params: VideoBrainRequest): Promise<{
  interactionId?: string;
  status: string;
  videoDataUrl?: string;
}> {
  const {
    prompt,
    aspectRatio = '16:9',
    duration = '6s',
    resolution = '720p',
    nativeAudio = true,
    sourceImage,
  } = params;

  if (!prompt?.trim()) {
    throw new Error('Please describe the video you would like ZORA to generate.');
  }

  const cleanPrompt = nativeAudio
    ? prompt.trim()
    : `${prompt.trim()} (silent visual sequence without spoken dialogue or background music)`;

  const ai = getV1BetaBackendClient();
  const input = sourceImage?.base64
    ? [
        { type: 'image' as const, mime_type: sourceImage.mimeType || 'image/png', data: sourceImage.base64 },
        { type: 'text' as const, text: cleanPrompt },
      ]
    : cleanPrompt;

  const interaction = await ai.interactions.create({
    model: ZORA_MODELS.video.primary,
    input,
    background: true,
    store: true,
    response_format: {
      type: 'video',
      aspect_ratio: aspectRatio,
      duration,
      resolution,
    },
  });

  const videoPart = interaction.output_video;
  if (videoPart?.data) {
    return {
      interactionId: interaction.id,
      status: interaction.status || 'completed',
      videoDataUrl: `data:${videoPart.mime_type || 'video/mp4'};base64,${videoPart.data}`,
    };
  }
  if (videoPart?.uri) {
    return {
      interactionId: interaction.id,
      status: interaction.status || 'completed',
      videoDataUrl: videoPart.uri,
    };
  }

  return {
    interactionId: interaction.id,
    status: interaction.status || 'in_progress',
  };
}

export async function pollVideoBrainStatus(interactionId: string): Promise<{
  interactionId?: string;
  status?: string;
  videoDataUrl?: string;
}> {
  const ai = getV1BetaBackendClient();
  const interaction = await ai.interactions.get(interactionId);
  const videoPart = interaction.output_video;
  let videoDataUrl: string | undefined;
  if (videoPart?.data) {
    videoDataUrl = `data:${videoPart.mime_type || 'video/mp4'};base64,${videoPart.data}`;
  } else if (videoPart?.uri) {
    videoDataUrl = videoPart.uri;
  }
  return {
    interactionId: interaction.id,
    status: interaction.status,
    videoDataUrl,
  };
}
