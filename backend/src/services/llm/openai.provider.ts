import OpenAI from 'openai';
import { LLMProvider, LLMCompletionOptions, LLMCompletionResult } from './types';

const LLM_TIMEOUT_MS = parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10);

export class OpenAIProvider implements LLMProvider {
  readonly name = 'openai';
  readonly model: string;
  private client: OpenAI;
  private customKey: string | undefined;

  constructor(model?: string, customApiKey?: string) {
    this.model = model || 'gpt-4o-mini';
    this.customKey = customApiKey;
    this.client = new OpenAI({
      apiKey: customApiKey || process.env.OPENAI_API_KEY || '',
      timeout: LLM_TIMEOUT_MS,
    });
  }

  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResult> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: options.messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
      ...(options.jsonMode ? { response_format: { type: 'json_object' as const } } : {}),
    });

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
    return !!(this.customKey || process.env.OPENAI_API_KEY);
  }
}
