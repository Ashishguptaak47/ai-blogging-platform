import OpenAI from 'openai';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { parseJsonSafe, linesToTopics } from '../utils/parseJson.js';
import { topicPrompt, generatePrompt, improvePrompt, LENGTH_WORDS } from './prompts.js';

/**
 * Thin service around the official `openai` SDK.
 *
 * Because many providers (OpenRouter, Groq, Together, local Ollama, Azure...)
 * expose an OpenAI-compatible Chat Completions API, switching provider is just
 * a matter of changing LLM_BASE_URL, LLM_API_KEY and LLM_MODEL.
 *
 * The SDK already gives us:
 *  - timeout  : request is aborted after LLM_TIMEOUT_MS
 *  - maxRetries: automatic retry with exponential backoff on 408/409/429/5xx
 *                and network errors
 *
 * The factory takes an optional `client` so tests can inject a fake.
 */
export function createLlmService({
  client,
  model = env.LLM_MODEL,
  jsonMode = env.LLM_JSON_MODE,
} = {}) {
  let sdk = client;

  function getClient() {
    if (sdk) return sdk;
    if (!env.LLM_API_KEY) {
      throw ApiError.unavailable('AI features are not configured (LLM_API_KEY is missing)');
    }
    sdk = new OpenAI({
      apiKey: env.LLM_API_KEY,
      baseURL: env.LLM_BASE_URL, // undefined -> https://api.openai.com/v1
      timeout: env.LLM_TIMEOUT_MS,
      maxRetries: env.LLM_MAX_RETRIES,
    });
    return sdk;
  }

  /** Convert provider errors into clean HTTP errors for our clients. */
  function mapError(err) {
    if (err instanceof ApiError) return err;
    if (err?.name === 'AbortError' || err instanceof OpenAI.APIUserAbortError) {
      return new ApiError(499, 'Request cancelled');
    }
    if (err instanceof OpenAI.APIConnectionTimeoutError) {
      return new ApiError(504, 'The AI provider took too long to respond');
    }
    if (err instanceof OpenAI.APIError) {
      if (err.status === 401 || err.status === 403) return ApiError.badGateway('AI provider rejected our credentials');
      if (err.status === 429) return ApiError.unavailable('AI provider is rate limiting us, try again shortly');
      if (err.status === 400) return ApiError.badRequest('AI provider rejected the request');
      return ApiError.badGateway('AI provider error');
    }
    return err;
  }

  async function chat(messages, { json = false, temperature = 0.7, maxTokens, signal } = {}) {
    try {
      const completion = await getClient().chat.completions.create(
        {
          model,
          messages,
          temperature,
          ...(maxTokens ? { max_tokens: maxTokens } : {}),
          ...(json && jsonMode ? { response_format: { type: 'json_object' } } : {}),
        },
        { signal }
      );
      const text = completion.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) throw ApiError.badGateway('AI provider returned an empty response');
      return { text, usage: completion.usage ?? null };
    } catch (err) {
      throw mapError(err);
    }
  }

  // Roughly 1 token ~ 0.75 words; leave headroom so the model can finish.
  const tokensFor = (length) => Math.ceil((LENGTH_WORDS[length] ?? 1200) * 2);

  return {
    /** -> [{ title, angle, keywords[] }] */
    async suggestTopics({ niche, keywords, audience, count = 5 }) {
      const { text, usage } = await chat(topicPrompt({ niche, keywords, audience, count }), {
        json: true,
        temperature: 0.9, // higher temperature = more varied ideas
      });

      // Accept {"topics":[...]}, a bare array, or fall back to line parsing.
      const parsed = parseJsonSafe(text);
      let topics = Array.isArray(parsed) ? parsed : parsed?.topics;
      if (!Array.isArray(topics)) topics = linesToTopics(text);

      const clean = topics
        .map((t) => (typeof t === 'string' ? { title: t } : t))
        .filter((t) => t && typeof t.title === 'string' && t.title.trim())
        .slice(0, count)
        .map((t) => ({
          title: t.title.trim().slice(0, 120),
          angle: typeof t.angle === 'string' ? t.angle.trim() : '',
          keywords: Array.isArray(t.keywords) ? t.keywords.map(String).slice(0, 6) : [],
        }));

      if (!clean.length) throw ApiError.badGateway('Could not parse topic suggestions from the AI response');
      return { topics: clean, usage };
    },

    /** -> { content (markdown), usage } */
    async generatePost({ title, outline, keywords, tone = 'professional', length = 'medium' }) {
      const { text, usage } = await chat(generatePrompt({ title, outline, keywords, tone, length }), {
        temperature: 0.7,
        maxTokens: tokensFor(length),
      });
      return { content: stripWrappingFence(text), usage };
    },

    /**
     * Async generator that yields text chunks as the model produces them.
     * The caller passes an AbortSignal so we stop paying for tokens when the
     * browser disconnects.
     */
    async *streamPost({ title, outline, keywords, tone = 'professional', length = 'medium' }, { signal } = {}) {
      let stream;
      try {
        stream = await getClient().chat.completions.create(
          {
            model,
            messages: generatePrompt({ title, outline, keywords, tone, length }),
            temperature: 0.7,
            max_tokens: tokensFor(length),
            stream: true,
          },
          { signal }
        );
        for await (const chunk of stream) {
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        }
      } catch (err) {
        throw mapError(err);
      }
    },

    /** mode: rewrite | grammar | expand | shorten | seo */
    async improve({ content, mode = 'rewrite', instructions }) {
      if (mode === 'seo') {
        const { text, usage } = await chat(improvePrompt({ content, mode }), { json: true, temperature: 0.4 });
        const data = parseJsonSafe(text, {});
        return {
          seo: {
            metaDescription: String(data.metaDescription ?? '').slice(0, 160),
            titleSuggestions: Array.isArray(data.titleSuggestions) ? data.titleSuggestions.map(String).slice(0, 5) : [],
            tags: Array.isArray(data.tags) ? data.tags.map((t) => String(t).toLowerCase()).slice(0, 6) : [],
          },
          usage,
        };
      }
      const { text, usage } = await chat(improvePrompt({ content, mode, instructions }), {
        temperature: mode === 'grammar' ? 0.2 : 0.7,
      });
      return { content: stripWrappingFence(text), usage };
    },
  };
}

/** Models sometimes wrap the whole answer in ```markdown ... ``` - remove that. */
export function stripWrappingFence(text = '') {
  const m = text.trim().match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  return (m ? m[1] : text).trim();
}

// Default singleton used by the running app.
export const llmService = createLlmService();
