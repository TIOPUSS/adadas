import { GoogleGenerativeAI } from '@google/generative-ai';
import { LLMProvider, LLMCompletionOptions, LLMCompletionResult } from './types';

const LLM_TIMEOUT_MS = parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10);

function withTimeout<T>(promise: Promise<T>, ms: number, name: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`LLM ${name} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini';
  readonly model: string;
  private client: GoogleGenerativeAI;
  private customKey: string | undefined;

  constructor(model?: string, customApiKey?: string) {
    this.model = model || 'gemini-2.5-flash';
    this.customKey = customApiKey;
    const apiKey = customApiKey || process.env.GOOGLE_API_KEY || '';
    this.client = new GoogleGenerativeAI(apiKey);
  }

  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResult> {
    const model = this.client.getGenerativeModel({
      model: this.model,
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxTokens ?? 1024,
        ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    });

    const systemMessage = options.messages.find(m => m.role === 'system');
    const chatMessages = options.messages.filter(m => m.role !== 'system');

    let historyMessages = chatMessages.slice(0, -1);
    if (historyMessages.length > 0 && historyMessages[0].role === 'assistant') {
      historyMessages = historyMessages.slice(1);
    }
    const history = historyMessages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const lastMessage = chatMessages[chatMessages.length - 1];

    const chat = model.startChat({
      history,
      ...(systemMessage ? { systemInstruction: { role: 'user', parts: [{ text: systemMessage.content }] } } : {}),
    });

    const result = await withTimeout(
      chat.sendMessage(lastMessage.content),
      LLM_TIMEOUT_MS,
      'gemini',
    );
    const response = result.response;
    const text = response.text();
    const usage = response.usageMetadata;

    return {
      content: text,
      usage: usage ? {
        promptTokens: usage.promptTokenCount || 0,
        completionTokens: usage.candidatesTokenCount || 0,
        totalTokens: usage.totalTokenCount || 0,
      } : undefined,
      model: this.model,
      provider: 'gemini',
    };
  }

  isAvailable(): boolean {
    return !!(this.customKey || process.env.GOOGLE_API_KEY);
  }
}
