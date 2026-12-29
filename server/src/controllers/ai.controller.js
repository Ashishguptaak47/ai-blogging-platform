import { wordCount } from '../utils/text.js';

/**
 * Controllers are created by a factory that receives the LLM service.
 * This is simple dependency injection: production passes the real service,
 * tests pass a fake one - no network calls, no API key needed.
 */
export function createAiController(llm) {
  return {
    /** POST /api/ai/topics */
    async topics(req, res) {
      const { topics } = await llm.suggestTopics(req.valid.body);
      res.json({ topics });
    },

    /** POST /api/ai/generate - waits for the full article, returns JSON */
    async generate(req, res) {
      const { content } = await llm.generatePost(req.valid.body);
      res.json({ content, wordCount: wordCount(content) });
    },

    /**
     * POST /api/ai/generate/stream - Server-Sent Events.
     * Each chunk is sent as `data: {"delta":"..."}` so the browser can show the
     * article being written in real time (much better perceived latency).
     */
    async generateStream(req, res) {
      const controller = new AbortController();
      // If the user closes the tab / clicks Stop, stop the upstream LLM call too.
      res.on('close', () => {
        if (!res.writableFinished) controller.abort();
      });

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', // disable proxy buffering (nginx)
      });
      res.flushHeaders?.();

      const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      let full = '';
      try {
        for await (const delta of llm.streamPost(req.valid.body, { signal: controller.signal })) {
          full += delta;
          send('chunk', { delta });
        }
        send('done', { wordCount: wordCount(full) });
      } catch (err) {
        if (!controller.signal.aborted) {
          send('error', { message: err.statusCode ? err.message : 'Generation failed' });
        }
      } finally {
        res.end();
      }
    },

    /** POST /api/ai/improve - rewrite/grammar/expand/shorten or SEO metadata */
    async improve(req, res) {
      const result = await llm.improve(req.valid.body);
      const { usage, ...data } = result;
      res.json(data);
    },
  };
}
