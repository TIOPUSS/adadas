import Groq from 'groq-sdk';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';

const audioLogger = logger.child({ service: 'audio-transcription' });

const TRANSCRIPTION_TIMEOUT_MS = parseInt(process.env.TRANSCRIPTION_TIMEOUT_MS || '30000', 10);

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

function resolveMediaPath(mediaUrl: string): string {
  if (mediaUrl.startsWith('/media/')) {
    const candidate = path.resolve(__dirname, '../../public', mediaUrl.replace(/^\//, ''));
    if (fs.existsSync(candidate)) return candidate;
  }

  const basename = path.basename(mediaUrl);
  const publicMedia = path.resolve(__dirname, '../../public/media', basename);
  if (fs.existsSync(publicMedia)) return publicMedia;

  if (path.isAbsolute(mediaUrl) && fs.existsSync(mediaUrl)) return mediaUrl;

  throw new Error(`Audio file not found: ${mediaUrl}`);
}

export interface TranscriptionResult {
  text: string;
  provider: 'gemini' | 'groq' | 'openai';
  duration?: number;
  language?: string;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.ogg': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.wav': 'audio/wav',
    '.webm': 'audio/webm',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
  };
  return mimeMap[ext] || 'audio/ogg';
}

async function transcribeWithGemini(
  filePath: string,
  apiKey: string,
): Promise<TranscriptionResult> {
  const fileBuffer = fs.readFileSync(filePath);
  const base64Audio = fileBuffer.toString('base64');
  const mimeType = getMimeType(filePath);
  const fileName = path.basename(filePath);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

  const body = {
    contents: [{
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Audio,
          },
        },
        {
          text: 'Transcreva este áudio em português brasileiro. Retorne APENAS o texto transcrito, sem formatação, sem aspas, sem explicações. Se o áudio estiver vazio ou inaudível, retorne "inaudível".',
        },
      ],
    }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 2048,
    },
  };

  const response = await withTimeout(
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    TRANSCRIPTION_TIMEOUT_MS,
    'Gemini Audio',
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.substring(0, 200)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

  audioLogger.info({
    provider: 'gemini',
    file: fileName,
    textLength: text.length,
    mimeType,
  }, 'Audio transcribed via Gemini');

  return {
    text,
    provider: 'gemini',
    language: 'pt',
  };
}

async function transcribeWithGroq(
  filePath: string,
  apiKey: string,
): Promise<TranscriptionResult> {
  const client = new Groq({ apiKey, timeout: TRANSCRIPTION_TIMEOUT_MS });

  const fileStream = fs.createReadStream(filePath);
  const fileName = path.basename(filePath);

  const response = await withTimeout(
    client.audio.transcriptions.create({
      file: fileStream,
      model: 'whisper-large-v3',
      language: 'pt',
      response_format: 'verbose_json',
    }),
    TRANSCRIPTION_TIMEOUT_MS,
    'Groq Whisper',
  );

  audioLogger.info({
    provider: 'groq',
    file: fileName,
    textLength: response.text?.length,
    duration: (response as any).duration,
  }, 'Audio transcribed via Groq');

  return {
    text: response.text || '',
    provider: 'groq',
    duration: (response as any).duration,
    language: (response as any).language || 'pt',
  };
}

async function transcribeWithOpenAI(
  filePath: string,
  apiKey: string,
): Promise<TranscriptionResult> {
  const client = new OpenAI({ apiKey, timeout: TRANSCRIPTION_TIMEOUT_MS });

  const fileStream = fs.createReadStream(filePath);

  const response = await withTimeout(
    client.audio.transcriptions.create({
      file: fileStream,
      model: 'whisper-1',
      language: 'pt',
      response_format: 'verbose_json',
    }),
    TRANSCRIPTION_TIMEOUT_MS,
    'OpenAI Whisper',
  );

  const fileName = path.basename(filePath);
  audioLogger.info({
    provider: 'openai',
    file: fileName,
    textLength: response.text?.length,
    duration: (response as any).duration,
  }, 'Audio transcribed via OpenAI');

  return {
    text: response.text || '',
    provider: 'openai',
    duration: (response as any).duration,
    language: (response as any).language || 'pt',
  };
}

export async function transcribeAudio(
  mediaUrl: string,
  tenant?: {
    groqApiKey?: string | null;
    openaiApiKey?: string | null;
    googleApiKey?: string | null;
  },
): Promise<TranscriptionResult | null> {
  let filePath: string;
  try {
    filePath = resolveMediaPath(mediaUrl);
  } catch (err: any) {
    audioLogger.warn({ mediaUrl, error: err.message }, 'Cannot resolve audio file path');
    return null;
  }

  const stat = fs.statSync(filePath);
  const maxSize = 25 * 1024 * 1024;
  if (stat.size > maxSize) {
    audioLogger.warn({ filePath, size: stat.size }, 'Audio file too large for transcription (>25MB)');
    return null;
  }

  if (stat.size < 100) {
    audioLogger.warn({ filePath, size: stat.size }, 'Audio file too small — likely empty');
    return null;
  }

  const googleKey = decryptIfNeeded(tenant?.googleApiKey) || process.env.GOOGLE_API_KEY;
  const groqKey = decryptIfNeeded(tenant?.groqApiKey) || process.env.GROQ_API_KEY;
  const openaiKey = decryptIfNeeded(tenant?.openaiApiKey) || process.env.OPENAI_API_KEY;

  const providers: Array<{
    name: 'gemini' | 'groq' | 'openai';
    fn: (fp: string, key: string) => Promise<TranscriptionResult>;
    key: string | undefined;
  }> = [];

  if (googleKey) {
    providers.push({ name: 'gemini', fn: transcribeWithGemini, key: googleKey });
  }
  if (groqKey) {
    providers.push({ name: 'groq', fn: transcribeWithGroq, key: groqKey });
  }
  if (openaiKey) {
    providers.push({ name: 'openai', fn: transcribeWithOpenAI, key: openaiKey });
  }

  if (providers.length === 0) {
    audioLogger.warn('No transcription API keys available (GOOGLE_API_KEY, GROQ_API_KEY or OPENAI_API_KEY)');
    return null;
  }

  for (const prov of providers) {
    try {
      const result = await prov.fn(filePath, prov.key!);
      if (result.text && result.text.trim().length > 0 && result.text.trim().toLowerCase() !== 'inaudível') {
        return result;
      }
      audioLogger.warn({ provider: prov.name }, 'Transcription returned empty text');
    } catch (err: any) {
      audioLogger.warn({
        provider: prov.name,
        error: err.message,
      }, 'Transcription failed, trying next provider');
    }
  }

  audioLogger.error({ filePath }, 'All transcription providers failed');
  return null;
}

export const audioTranscriptionService = {
  transcribeAudio,
  resolveMediaPath,
};
