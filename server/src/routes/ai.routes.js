import { Router } from 'express';
import { createAiController } from '../controllers/ai.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { topicsBody, generateBody, improveBody } from '../validators/schemas.js';

export function createAiRouter(llm) {
  const ai = createAiController(llm);
  const router = Router();

  // Every AI route: must be logged in, then per-user rate limit (cost control).
  router.use(requireAuth, aiLimiter);

  router.post('/topics', validate({ body: topicsBody }), ai.topics);
  router.post('/generate', validate({ body: generateBody }), ai.generate);
  router.post('/generate/stream', validate({ body: generateBody }), ai.generateStream);
  router.post('/improve', validate({ body: improveBody }), ai.improve);

  return router;
}
