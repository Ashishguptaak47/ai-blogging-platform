import request from 'supertest';
import { createApp } from '../src/app.js';
import { signToken } from '../src/middleware/auth.js';

/**
 * HTTP-level tests with supertest. The LLM service is replaced by a fake, so
 * no API key or network is needed. These routes do not touch MongoDB
 * (validation/auth fail before any query, and AI routes never hit the DB).
 */
const fakeLlm = {
  suggestTopics: async ({ count }) => ({
    topics: Array.from({ length: count }, (_, i) => ({ title: `Topic ${i + 1}`, angle: '', keywords: [] })),
  }),
  generatePost: async ({ title }) => ({ content: `## ${title}\n\nSome generated words here.` }),
  improve: async () => ({ content: 'Improved text', usage: { total_tokens: 1 } }),
  async *streamPost() {
    yield 'Hello ';
    yield 'world';
  },
};

const app = createApp({ llm: fakeLlm });
const token = signToken({ id: '64b7f0c2a1b2c3d4e5f60718', name: 'Test User' });
const auth = { Authorization: `Bearer ${token}` };

describe('basic routes', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('unknown route returns a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/Route not found/);
  });

  test('malformed JSON returns 400', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });
});

describe('validation', () => {
  test('register rejects a weak password and invalid email', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'x', password: '123' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('posts list rejects limit > 50', async () => {
    const res = await request(app).get('/api/posts?limit=500');
    expect(res.status).toBe(400);
  });

  test('PATCH with a non-ObjectId id returns 400', async () => {
    const res = await request(app).patch('/api/posts/not-an-id').set(auth).send({ title: 'New title' });
    expect(res.status).toBe(400);
  });
});

describe('auth middleware', () => {
  test('AI routes require a token', async () => {
    const res = await request(app).post('/api/ai/topics').send({ niche: 'react' });
    expect(res.status).toBe(401);
  });

  test('a tampered token is rejected', async () => {
    const res = await request(app)
      .post('/api/ai/topics')
      .set('Authorization', `Bearer ${token}x`)
      .send({ niche: 'react' });
    expect(res.status).toBe(401);
  });
});

describe('AI routes (mocked LLM)', () => {
  test('POST /api/ai/topics returns N topics', async () => {
    const res = await request(app).post('/api/ai/topics').set(auth).send({ niche: 'web development', count: 3 });
    expect(res.status).toBe(200);
    expect(res.body.topics).toHaveLength(3);
  });

  test('POST /api/ai/generate returns markdown and a word count', async () => {
    const res = await request(app)
      .post('/api/ai/generate')
      .set(auth)
      .send({ title: 'Why React Hooks', tone: 'casual', length: 'short' });
    expect(res.status).toBe(200);
    expect(res.body.content).toContain('## Why React Hooks');
    expect(res.body.wordCount).toBeGreaterThan(0);
  });

  test('POST /api/ai/generate rejects an unknown tone', async () => {
    const res = await request(app).post('/api/ai/generate').set(auth).send({ title: 'Hello there', tone: 'angry' });
    expect(res.status).toBe(400);
  });

  test('POST /api/ai/improve does not leak token usage', async () => {
    const res = await request(app)
      .post('/api/ai/improve')
      .set(auth)
      .send({ content: 'This is some text that needs to be improved.', mode: 'rewrite' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ content: 'Improved text' });
  });

  test('POST /api/ai/generate/stream sends SSE chunk and done events', async () => {
    const res = await request(app).post('/api/ai/generate/stream').set(auth).send({ title: 'Streaming test' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(res.text).toContain('event: chunk\ndata: {"delta":"Hello "}');
    expect(res.text).toContain('event: done');
  });
});
