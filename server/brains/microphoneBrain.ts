import { ZORA_MODELS } from '../models.config.ts';
import { getBackendClient, getV1BetaBackendClient } from './sharedClient.ts';

export async function runMicrophoneTranscribeBrain(params: {
  base64: string;
  mimeType?: string;
  languageHint?: string;
  translateTo?: string;
}): Promise<{ text: string; translatedText?: string }> {
  const ai = getBackendClient();
  const { base64, mimeType = 'audio/webm', languageHint = 'auto', translateTo = 'off' } = params;

  const prompt =
    languageHint === 'ar'
      ? 'Transcribe this speech fast and accurately verbatim, prioritizing Egyptian Arabic dialect as well as Gulf, Levantine, Maghrebi, Modern Standard Arabic, and English words. Output ONLY the transcribed text.'
      : 'Auto-detect speech fast (prioritizing Arabic dialects starting with Egyptian Arabic, and English) and transcribe accurately verbatim. Output ONLY the transcribed text.';

  const response = await ai.models.generateContent({
    model: ZORA_MODELS.microphone.transcribe,
    contents: {
      parts: [
        { inlineData: { mimeType, data: base64 } },
        { text: prompt },
      ],
    },
  });

  const text = (response.text || '').trim();
  if (text && translateTo && translateTo !== 'off') {
    const translated = await runMicrophoneTranslateBrain({ text, targetLanguage: translateTo });
    return { text: translated, translatedText: translated };
  }

  return { text };
}

export async function runMicrophoneTranslateBrain(params: {
  text: string;
  targetLanguage: string;
}): Promise<string> {
  const clean = params.text.trim();
  if (!clean || !params.targetLanguage || params.targetLanguage === 'off') {
    return clean;
  }

  const ai = getBackendClient();
  const response = await ai.models.generateContent({
    model: ZORA_MODELS.microphone.translate,
    contents: `Translate the following spoken text naturally and accurately into "${params.targetLanguage}". Output ONLY the translated text without quotes, notes, or explanations:\n\n${clean}`,
  });

  return (response.text || clean).trim();
}

export async function runTtsBrain(params: {
  text: string;
  voiceName?: string;
  style?: string;
}): Promise<string> {
  const { text, voiceName = 'Kore', style = 'Natural, clear, expressive assistant' } = params;
  const ttsAi = getV1BetaBackendClient();
  const cleanText = text.replace(/```[\s\S]*?```/g, 'code snippet').slice(0, 2000);

  const response = await ttsAi.models.generateContent({
    model: ZORA_MODELS.tts.primary,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: { style },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('ZORA could not synthesize audio for this message.');
  }
  return `data:audio/wav;base64,${base64Audio}`;
}
