import { LLMProvider, LLMProviderType, LLMCompletionOptions, LLMCompletionResult } from './types';
import { GroqProvider } from './groq.provider';
import { GeminiProvider } from './gemini.provider';
import { OpenAIProvider } from './openai.provider';
import logger from '../../lib/logger';

export { LLMProvider, LLMProviderType, LLMCompletionOptions, LLMCompletionResult, LLMMessage } from './types';

const llmLogger = logger.child({ service: 'llm' });

const providerCache: Map<string, LLMProvider> = new Map();

function createProvider(type: LLMProviderType, customApiKey?: string): LLMProvider {
  const cacheKey = customApiKey ? `${type}:${customApiKey.slice(0, 8)}` : type;
  if (!customApiKey && providerCache.has(cacheKey)) {
    return providerCache.get(cacheKey)!;
  }

  let provider: LLMProvider;
  switch (type) {
    case 'groq':
      provider = new GroqProvider(undefined, customApiKey);
      break;
    case 'gemini':
      provider = new GeminiProvider(undefined, customApiKey);
      break;
    case 'openai':
      provider = new OpenAIProvider(undefined, customApiKey);
      break;
    case 'anthropic':
      throw new Error(`Provider "anthropic" not yet implemented.`);
    default:
      throw new Error(`Unknown LLM provider: ${type}`);
  }

  if (!customApiKey) {
    providerCache.set(cacheKey, provider);
  }
  return provider;
}

class FallbackProvider implements LLMProvider {
  readonly name: string;
  readonly model: string;
  private primaryType: LLMProviderType;
  private fallbackType: LLMProviderType;
  private customApiKey?: string;

  constructor(primaryType: LLMProviderType, fallbackType: LLMProviderType, customApiKey?: string) {
    this.primaryType = primaryType;
    this.fallbackType = fallbackType;
    this.customApiKey = customApiKey;
    this.name = `${primaryType}+${fallbackType}`;
    this.model = createProvider(primaryType, customApiKey).model;
  }

  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResult> {
    const primary = createProvider(this.primaryType, this.customApiKey);
    const fallback = createProvider(this.fallbackType, this.customApiKey);

    if (primary.isAvailable()) {
      try {
        return await primary.complete(options);
      } catch (err: any) {
        llmLogger.warn({
          primary: this.primaryType,
          fallback: this.fallbackType,
          error: err.message,
        }, 'Primary LLM failed, falling back');
      }
    } else {
      llmLogger.warn({ primary: this.primaryType }, 'Primary LLM not available, using fallback');
    }

    if (!fallback.isAvailable()) {
      llmLogger.error({
        primary: this.primaryType,
        fallback: this.fallbackType,
      }, 'Both primary and fallback LLM unavailable');
      throw new Error(`No LLM provider available. Primary: ${this.primaryType}, Fallback: ${this.fallbackType}. Check API keys.`);
    }

    try {
      return await fallback.complete(options);
    } catch (fallbackErr: any) {
      llmLogger.error({
        primary: this.primaryType,
        fallback: this.fallbackType,
        fallbackError: fallbackErr.message,
      }, 'Fallback LLM also failed');
      throw fallbackErr;
    }
  }

  isAvailable(): boolean {
    const primary = createProvider(this.primaryType, this.customApiKey);
    const fallback = createProvider(this.fallbackType, this.customApiKey);
    return primary.isAvailable() || fallback.isAvailable();
  }
}

export function getLLMProvider(customApiKey?: string, type?: LLMProviderType): LLMProvider {
  const providerType = type || (process.env.LLM_PROVIDER as LLMProviderType) || 'gemini';
  const fallbackType = process.env.LLM_FALLBACK_PROVIDER as LLMProviderType | undefined;

  if (fallbackType && fallbackType !== providerType) {
    return new FallbackProvider(providerType, fallbackType, customApiKey);
  }

  return createProvider(providerType, customApiKey);
}

export function getAvailableProviders(): { type: LLMProviderType; available: boolean }[] {
  const types: LLMProviderType[] = ['groq', 'openai', 'anthropic', 'gemini'];
  return types.map(type => {
    try {
      const provider = createProvider(type);
      return { type, available: provider.isAvailable() };
    } catch {
      return { type, available: false };
    }
  });
}
