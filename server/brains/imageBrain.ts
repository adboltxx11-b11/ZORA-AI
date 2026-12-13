import { Background, ImageReferenceType, ImageTask } from '@google/genai';
import { ZORA_MODELS } from '../models.config.ts';
import { getBackendClient, getV1BetaBackendClient } from './sharedClient.ts';

export interface ImageBrainRequest {
  prompt?: string;
  mode?: 'generate' | 'edit' | 'inpaint' | 'upscale' | 'style' | 'variations';
  aspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K';
  quality?: 'standard' | 'pro';
  transparent?: boolean;
  sourceImage?: { base64: string; mimeType: string };
  maskImage?: { base64: string; mimeType: string };
}

export async function runImageBrain(params: ImageBrainRequest): Promise<{
  images: string[];
  caption: string;
}> {
  const {
    prompt = '',
    mode = 'generate',
    aspectRatio = '1:1',
    imageSize = '1K',
    quality = 'standard',
    transparent = false,
    sourceImage,
    maskImage,
  } = params;

  const needsPro =
    quality === 'pro' ||
    mode === 'upscale' ||
    mode === 'inpaint' ||
    transparent ||
    imageSize === '2K' ||
    imageSize === '4K';

  const model = needsPro ? ZORA_MODELS.image.pro : ZORA_MODELS.image.standard;
  const ai = needsPro ? getV1BetaBackendClient() : getBackendClient();
  const parts: Array<Record<string, unknown>> = [];

  if (mode === 'upscale') {
    if (!sourceImage?.base64) {
      throw new Error('Source image is required for upscaling.');
    }
    parts.push({
      inlineData: {
        mimeType: sourceImage.mimeType || 'image/png',
        data: sourceImage.base64,
      },
    });
    const response = await ai.models.generateContent({
      model: ZORA_MODELS.image.pro,
      contents: { parts },
      config: {
        imageConfig: {
          task: ImageTask.UPSCALE,
          imageSize: imageSize === '4K' ? '4K' : '2K',
        },
      },
    });
    const images: string[] = [];
    for (const p of response.candidates?.[0]?.content?.parts ?? []) {
      if ((p as { thought?: boolean }).thought) continue;
      if (p.inlineData?.data) {
        images.push(`data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`);
      }
    }
    return { images, caption: '' };
  }

  if (sourceImage?.base64) {
    if (mode === 'inpaint' && maskImage?.base64) {
      parts.push({
        inlineData: { mimeType: sourceImage.mimeType || 'image/png', data: sourceImage.base64 },
        imageMetadata: { referenceType: ImageReferenceType.BASE_IMAGE },
      });
      parts.push({
        inlineData: { mimeType: maskImage.mimeType || 'image/png', data: maskImage.base64 },
        imageMetadata: { referenceType: ImageReferenceType.MASK },
      });
    } else {
      parts.push({
        inlineData: { mimeType: sourceImage.mimeType || 'image/png', data: sourceImage.base64 },
      });
    }
  }

  let finalPrompt = prompt.trim();
  if (mode === 'variations' && sourceImage?.base64) {
    finalPrompt = finalPrompt
      ? `Create a fresh artistic variation of this image: ${finalPrompt}`
      : 'Create a distinct, high-craft variation preserving the core subject and spirit of this image.';
  } else if (mode === 'style' && sourceImage?.base64) {
    finalPrompt = `Apply style transfer to this image: ${finalPrompt || 'editorial cinematic illustration with crisp detail'}`;
  }

  if (!finalPrompt) {
    throw new Error('Please describe the image you would like ZORA to create.');
  }
  parts.push({ text: finalPrompt });

  const imageConfig: Record<string, unknown> = { aspectRatio };
  if (needsPro) {
    imageConfig.imageSize = imageSize;
    if (transparent) {
      imageConfig.background = Background.TRANSPARENT;
    }
  }

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: { imageConfig },
  });

  const images: string[] = [];
  let caption = '';
  for (const p of response.candidates?.[0]?.content?.parts ?? []) {
    if ((p as { thought?: boolean }).thought) continue;
    if (p.inlineData?.data) {
      images.push(`data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`);
    } else if (p.text) {
      caption += p.text;
    }
  }

  return { images, caption };
}
