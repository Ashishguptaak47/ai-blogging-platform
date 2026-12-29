import { z } from 'zod';
import { TONES } from '../services/prompts.js';

const tags = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(10)
  .transform((arr) => [...new Set(arr)]); // de-duplicate

// ---------- auth ----------
export const registerBody = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters') // bcrypt only uses the first 72 bytes
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a number'),
});

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72),
});

// ---------- posts ----------
export const listPostsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  q: z.string().trim().max(100).optional(),
  tag: z.string().trim().toLowerCase().max(30).optional(),
  status: z.enum(['draft', 'published']).optional(), // used by /mine only
});

// Base shape WITHOUT defaults. Important: zod's .partial() keeps .default()
// values, so if PATCH reused the create schema, a request that only changes
// the title would silently reset status to "draft" and tags to [].
const postFields = {
  title: z.string().trim().min(3).max(160),
  content: z.string().min(1).max(100_000),
  tags,
  status: z.enum(['draft', 'published']),
  metaDescription: z.string().trim().max(160),
  excerpt: z.string().trim().max(300),
  aiGenerated: z.boolean(),
};

export const createPostBody = z.object({
  ...postFields,
  tags: tags.optional().default([]),
  status: postFields.status.default('draft'),
  metaDescription: postFields.metaDescription.optional(),
  excerpt: postFields.excerpt.optional(),
  aiGenerated: postFields.aiGenerated.optional().default(false),
});

// PATCH: every field optional (no defaults), but at least one must be present.
export const updatePostBody = z
  .object(postFields)
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Provide at least one field to update');

// ---------- ai ----------
const keywords = z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]);

export const topicsBody = z.object({
  niche: z.string().trim().min(2).max(200),
  keywords,
  audience: z.string().trim().max(120).optional(),
  count: z.coerce.number().int().min(1).max(10).default(5),
});

export const generateBody = z.object({
  title: z.string().trim().min(3).max(200),
  outline: z.string().trim().max(3000).optional(),
  keywords,
  tone: z.enum(TONES).default('professional'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
});

export const improveBody = z.object({
  content: z.string().trim().min(20).max(30_000),
  mode: z.enum(['rewrite', 'grammar', 'expand', 'shorten', 'seo']).default('rewrite'),
  instructions: z.string().trim().max(500).optional(),
});
