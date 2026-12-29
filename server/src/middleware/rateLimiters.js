import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import env from '../config/env.js';

const json = (message) => ({ error: { message } });

/** Generic limit for the whole API: protects against simple flooding. */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7', // sends RateLimit-* headers to the client
  legacyHeaders: false,
  message: json('Too many requests, please try again later.'),
});

/** Strict limit on login/register to slow down brute-force and credential stuffing. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true, // only failed attempts count
  message: json('Too many login attempts, please try again in 15 minutes.'),
});

/**
 * AI endpoints cost real money per call, so they are limited per *user*
 * (falls back to IP when unauthenticated). Mounted after requireAuth.
 */
export const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AI_RATE_LIMIT_PER_15_MIN,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
  message: json('AI usage limit reached. Please wait a few minutes.'),
});
