import Groq from 'groq-sdk';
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

export class GroqProvider implements LLMProvider {
  readonly name = 'groq';
  readonly model: string;
  private client: Groq;
  private customKey: string | undefined;

  constructor(model?: string, customApiKey?: string) {
    this.model = model || 'llama-3.3-70b-versatile';
    this.customKey = customApiKey;
    this.client = new Groq({
      apiKey: customApiKey || process.env.GROQ_API_KEY,
      timeout: LLM_TIMEOUT_MS,
    });
  }

  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResult> {
    const response = await withTimeout(
      this.client.chat.completions.create({
        model: this.model,
        messages: options.messages.map(m => ({
          role: m.role,
          content: m.content,
        })),
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 1024,
        ...(options.jsonMode ? { response_format: { type: 'json_object' as const } } : {}),
      }),
      LLM_TIMEOUT_MS,
      'groq',
    );

    const choice = response.choices[0];
    return {
      content: choice?.message?.content || '',
      usage: response.usage ? {
        promptTokens: response.usage.prompt_tokens,
        completionTokens: response.usage.completion_tokens,
        totalTokens: response.usage.total_tokens,
      } : undefined,
      model: this.model,
      provider: this.name,
    };
  }

  isAvailable(): boolean {
    return !!(this.customKey || process.env.GROQ_API_KEY);
  }
}
