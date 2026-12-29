import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

/**
 * All configuration is read from environment variables once, validated with zod,
 * and exported as a frozen object. The app fails fast on boot if something
 * required is missing, instead of failing later on the first request.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),

  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/ai_blog'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('dev-only-change-me-please'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  // Comma-separated list of allowed browser origins, e.g. "http://localhost:5173,https://myblog.com"
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  // LLM provider (OpenAI or any OpenAI-compatible API such as OpenRouter, Groq, Together, Ollama)
  // Empty strings in .env are treated as "not set"
  LLM_API_KEY: z.string().optional().transform((v) => v || undefined),
  LLM_BASE_URL: z.string().optional().transform((v) => v || undefined),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  // Some OpenAI-compatible providers do not support response_format=json_object
  LLM_JSON_MODE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  AI_RATE_LIMIT_PER_15_MIN: z.coerce.number().int().positive().default(30),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

const env = parsed.data;

if (env.NODE_ENV === 'production' && env.JWT_SECRET === 'dev-only-change-me-please') {
  console.error('JWT_SECRET must be set in production');
  process.exit(1);
}

export default Object.freeze({
  ...env,
  CORS_ORIGINS: env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
});
