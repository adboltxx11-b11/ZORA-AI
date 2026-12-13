import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { attachCallBrainWebSocket } from './server/brains/callBrain.ts';
import { runProgramCodingBrain, runWebsiteCodingBrain } from './server/brains/codingBrain.ts';
import { runImageBrain } from './server/brains/imageBrain.ts';
import {
  runMicrophoneTranscribeBrain,
  runMicrophoneTranslateBrain,
  runTtsBrain,
} from './server/brains/microphoneBrain.ts';
import { routeChatRequest } from './server/brains/routerBrain.ts';
import {
  type AttachmentInput,
  formatZoraError,
  hasBackendCredential,
  type HistoryTurn,
} from './server/brains/sharedClient.ts';
import { pollVideoBrainStatus, runVideoBrain } from './server/brains/videoBrain.ts';
import { runVisionFileBrain } from './server/brains/visionFileBrain.ts';

const app = express();
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ready: hasBackendCredential(),
    timestamp: new Date().toISOString(),
  });
});

// Unified Streaming Chat Router -> Chatbot, Coding, Image, Video, and Vision/File brains
app.post('/api/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const {
      message = '',
      history = [],
      attachments = [],
      thinkingMode = false,
      analyzeCode = false,
      personality = 'neutral',
      systemPrompt = '',
      language = 'auto',
      memories = [],
      userProfile,
      conversationSummary = '',
    } = req.body as {
      message?: string;
      history?: HistoryTurn[];
      attachments?: AttachmentInput[];
      thinkingMode?: boolean;
      useSearch?: boolean;
      analyzeCode?: boolean;
      personality?: string;
      systemPrompt?: string;
      language?: string;
      memories?: Array<{ title: string; content: string }>;
      userProfile?: { displayName?: string };
      conversationSummary?: string;
    };

    if (!message.trim() && (!Array.isArray(attachments) || attachments.length === 0)) {
      sendEvent({ type: 'error', error: 'Message or attachment is required.' });
      res.end();
      return;
    }

    await routeChatRequest({
      message,
      history: Array.isArray(history) ? history : [],
      attachments: Array.isArray(attachments) ? attachments : [],
      thinkingMode: Boolean(thinkingMode),
      useSearch: false,
      analyzeCode: Boolean(analyzeCode),
      knowledge: {
        personality,
        customPrompt: systemPrompt,
        language,
        memories: Array.isArray(memories) ? memories : [],
        userProfile,
        conversationSummary,
      },
      onEvent: sendEvent,
    });

    sendEvent({ type: 'done' });
    res.end();
  } catch (err) {
    const formatted = formatZoraError(err, 'chat');
    sendEvent({ type: 'error', error: formatted.message, code: formatted.code });
    res.end();
  }
});

// Dedicated Image Brain endpoint
app.post('/api/image/generate', async (req, res) => {
  try {
    const result = await runImageBrain(req.body || {});
    res.json(result);
  } catch (err) {
    const formatted = formatZoraError(err, 'image');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated Video Brain endpoint & status polling
app.post('/api/video/generate', async (req, res) => {
  try {
    const result = await runVideoBrain(req.body || {});
    res.json(result);
  } catch (err) {
    const formatted = formatZoraError(err, 'video');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.get('/api/video/status/:id', async (req, res) => {
  try {
    const status = await pollVideoBrainStatus(req.params.id);
    res.json(status);
  } catch (err) {
    const formatted = formatZoraError(err, 'video');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated Coding Brain endpoint (websites & full downloadable projects)
app.post('/api/studio/generate', async (req, res) => {
  try {
    const {
      kind,
      prompt = '',
      language = 'auto',
    } = req.body as {
      kind: 'website' | 'program';
      prompt?: string;
      language?: string;
    };

    if (!prompt.trim()) {
      res.status(400).json({ error: 'Please provide a prompt.' });
      return;
    }

    if (kind === 'website') {
      const site = await runWebsiteCodingBrain({ prompt, language });
      res.json(site);
      return;
    }

    if (kind === 'program') {
      const program = await runProgramCodingBrain({ prompt, language });
      res.json(program);
      return;
    }

    res.status(400).json({ error: 'Unsupported generation request.' });
  } catch (err) {
    const formatted = formatZoraError(err, 'code');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated Vision/File Brain endpoint
app.post('/api/files/analyze', async (req, res) => {
  try {
    const {
      instruction = 'Describe, OCR, summarize, and extract key data from this file.',
      attachment,
      attachments,
      transformToDownload = false,
      outputFilename = 'edited-file.txt',
    } = req.body as {
      instruction?: string;
      attachment?: AttachmentInput;
      attachments?: AttachmentInput[];
      transformToDownload?: boolean;
      outputFilename?: string;
    };

    const list = Array.isArray(attachments)
      ? attachments
      : attachment?.base64
        ? [attachment]
        : [];

    if (list.length === 0) {
      res.status(400).json({ error: 'File attachment is required.' });
      return;
    }

    const result = await runVisionFileBrain({
      instruction,
      attachments: list,
      transformToDownload,
      outputFilename,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatZoraError(err, 'file');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated Microphone Brain: speech-to-text + real-time translation
app.post('/api/audio/transcribe', async (req, res) => {
  try {
    const { base64, mimeType = 'audio/webm', languageHint = 'auto', translateTo = 'off' } = req.body as {
      base64?: string;
      mimeType?: string;
      languageHint?: string;
      translateTo?: string;
    };
    if (!base64) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }
    const result = await runMicrophoneTranscribeBrain({
      base64,
      mimeType,
      languageHint,
      translateTo,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatZoraError(err, 'audio');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

app.post('/api/audio/translate', async (req, res) => {
  try {
    const { text = '', targetLanguage = 'en' } = req.body as {
      text?: string;
      targetLanguage?: string;
    };
    if (!text.trim()) {
      res.json({ text: '' });
      return;
    }
    const translated = await runMicrophoneTranslateBrain({ text, targetLanguage });
    res.json({ text: translated });
  } catch (err) {
    const formatted = formatZoraError(err, 'audio');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated TTS voice output
app.post('/api/audio/tts', async (req, res) => {
  try {
    const { text = '', voiceName = 'Kore', style } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };
    if (!text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }
    const audioDataUrl = await runTtsBrain({ text, voiceName, style });
    res.json({ audioDataUrl });
  } catch (err) {
    const formatted = formatZoraError(err, 'audio');
    res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const server = http.createServer(app);

  // Real-time Call Brain over WebSocket (/api/live)
  attachCallBrainWebSocket(server);

  const distDir = path.resolve(process.cwd(), 'dist');
  const isCloudRunOrProd =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (!isCloudRunOrProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`ZORA server running on http://0.0.0.0:${port}`);
  });
}

startServer();
