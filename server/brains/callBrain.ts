import http from 'node:http';
import { type LiveServerMessage, Modality } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { ZORA_MODELS } from '../models.config.ts';
import { formatZoraError, getV1BetaBackendClient } from './sharedClient.ts';
import { buildSharedSystemInstruction, type SharedKnowledgeContext } from './sharedKnowledge.ts';

const CALL_BRAIN_ROLE = `You are ZORA's real-time hands-free Voice Call brain.
Speak naturally, concisely, and warmly in the caller's language and dialect (Arabic including Egyptian/Gulf/Levantine, English, or any language).
You share the exact same knowledge, user profile, memories, and conversation history as the text chat, so maintain seamless continuity across voice and text.
If asked to create an image, video, website, downloadable program, or search the web, politely apologize in the caller's language and dialect, explain briefly that ZORA was not programmed with that ability, and offer to help write code, explain, or analyze code instead.`;

export function attachCallBrainWebSocket(server: http.Server): void {
  const wss = new WebSocketServer({ server, path: '/api/live' });

  wss.on('connection', async (clientWs, req) => {
    const url = new URL(req.url || '/api/live', `http://${req.headers.host || 'localhost'}`);
    const voiceName = url.searchParams.get('voice') || 'Zephyr';
    const language = url.searchParams.get('lang') || 'auto';
    const personality = url.searchParams.get('personality') || 'neutral';

    let session: Awaited<ReturnType<ReturnType<typeof getV1BetaBackendClient>['live']['connect']>> | null = null;
    let contextReceived = false;

    const startLiveSession = async (knowledgeCtx: SharedKnowledgeContext) => {
      try {
        const liveAi = getV1BetaBackendClient();
        session = await liveAi.live.connect({
          model: ZORA_MODELS.call.live,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            systemInstruction: buildSharedSystemInstruction(knowledgeCtx, CALL_BRAIN_ROLE),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;
              const sc = message.serverContent;
              if (sc?.inputTranscription?.text) {
                clientWs.send(JSON.stringify({ type: 'inputTranscript', text: sc.inputTranscription.text }));
              }
              if (sc?.outputTranscription?.text) {
                clientWs.send(JSON.stringify({ type: 'outputTranscript', text: sc.outputTranscription.text }));
              }
              for (const part of sc?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
                }
              }
              if (sc?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
              if (sc?.turnComplete) {
                clientWs.send(JSON.stringify({ type: 'turnComplete' }));
              }
            },
            onerror: (err) => {
              const formatted = formatZoraError(err, 'call');
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: 'error', error: formatted.message }));
              }
            },
            onclose: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: 'closed' }));
              }
            },
          },
        });

        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'ready' }));
        }
      } catch (err) {
        const formatted = formatZoraError(err, 'call');
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'error', error: formatted.message }));
          clientWs.close();
        }
      }
    };

    // Wait briefly for client to send shared context frame, else start with URL defaults
    const fallbackTimer = setTimeout(() => {
      if (!contextReceived) {
        contextReceived = true;
        void startLiveSession({ language, personality });
      }
    }, 350);

    clientWs.on('message', (raw) => {
      try {
        const payload = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          memories?: Array<{ title: string; content: string }>;
          conversationSummary?: string;
          customPrompt?: string;
          userProfile?: { displayName?: string };
        };

        if (payload.type === 'context' && !contextReceived) {
          contextReceived = true;
          clearTimeout(fallbackTimer);
          void startLiveSession({
            language,
            personality,
            memories: payload.memories,
            conversationSummary: payload.conversationSummary,
            customPrompt: payload.customPrompt,
            userProfile: payload.userProfile,
          });
          return;
        }

        if (!session) return;
        if (payload.audio) {
          session.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (payload.text) {
          session.sendRealtimeInput({ text: payload.text });
        }
      } catch {
        // Ignore malformed client frame
      }
    });

    clientWs.on('close', () => {
      clearTimeout(fallbackTimer);
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });
}
