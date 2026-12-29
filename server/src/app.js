import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';

import env from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import postRoutes from './routes/post.routes.js';
import { createAiRouter } from './routes/ai.routes.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { llmService } from './services/llm.service.js';

/**
 * Builds the Express app without starting a server or connecting to MongoDB.
 * Keeping app creation separate from `listen()` lets tests import the app and
 * hit it with supertest. The LLM service is injectable for the same reason.
 */
export function createApp({ llm = llmService } = {}) {
  const app = express();

  // Behind a proxy/load balancer (Render, Nginx, Heroku) so req.ip is the real client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // ---- security & parsing ----
  app.use(helmet()); // secure HTTP headers (CSP, HSTS, noSniff, frameguard...)
  app.use(
    cors({
      origin(origin, cb) {
        // allow same-origin / server-to-server requests (no Origin header) and whitelisted origins
        if (!origin || env.CORS_ORIGINS.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    })
  );
  app.use(express.json({ limit: '200kb' })); // cap body size -> protects memory
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // ---- health check (used by Docker / load balancers / uptime monitors) ----
  app.get('/api/health', (_req, res) => {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    res.json({
      status: 'ok',
      uptime: Math.round(process.uptime()),
      db: states[mongoose.connection.readyState] ?? 'unknown',
      aiConfigured: Boolean(env.LLM_API_KEY),
      model: env.LLM_MODEL,
    });
  });

  // ---- routes ----
  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/posts', postRoutes);
  app.use('/api/ai', createAiRouter(llm));

  // ---- errors (must be last) ----
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
