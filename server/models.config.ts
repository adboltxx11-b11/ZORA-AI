/**
 * Central server-side model configuration for ZORA.
 * Model identifiers exist ONLY in this file so each brain can be tuned independently
 * without exposing internal model or provider details to the UI.
 */
export const ZORA_MODELS = {
  router: {
    primary: 'gemini-4-hydrogen',
  },
  chatbot: {
    primary: 'gemini-4-neon',
    fallback: 'gemini-4-hydrogen',
    emergencyFallback: 'gemini-3.5-flash-lite',
  },
  coding: {
    primary: 'gemini-4-neon',
    fallback: 'gemini-4-hydrogen',
  },
  microphone: {
    transcribe: 'gemini-3.5-transcribe',
    translate: 'gemini-3.5-flash-lite',
  },
  call: {
    live: 'gemini-4-live',
  },
  image: {
    standard: 'gemini-3.1-flash-lite-image',
    pro: 'gemini-nano-banana-3',
  },
  video: {
    primary: 'gemini-omni-1.2-flash',
  },
  visionFile: {
    primary: 'gemini-4-hydrogen',
  },
  tts: {
    primary: 'gemini-3.8-flash-lite-tts',
  },
} as const;
