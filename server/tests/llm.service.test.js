import { createLlmService } from '../src/services/llm.service.js';

/** Builds a fake OpenAI client whose chat.completions.create returns `text`. */
function fakeClient(text, spy = []) {
  return {
    chat: {
      completions: {
        create: async (params) => {
          spy.push(params);
          return { choices: [{ message: { content: text } }], usage: { total_tokens: 42 } };
        },
      },
    },
  };
}

describe('llm.service', () => {
  test('suggestTopics parses JSON-mode output and requests json_object', async () => {
    const calls = [];
    const llm = createLlmService({
      client: fakeClient(JSON.stringify({ topics: [{ title: 'A', angle: 'x', keywords: ['k'] }, { title: 'B' }] }), calls),
      model: 'test-model',
      jsonMode: true,
    });
    const { topics } = await llm.suggestTopics({ niche: 'react', count: 2 });

    expect(topics).toEqual([
      { title: 'A', angle: 'x', keywords: ['k'] },
      { title: 'B', angle: '', keywords: [] },
    ]);
    expect(calls[0].model).toBe('test-model');
    expect(calls[0].response_format).toEqual({ type: 'json_object' });
  });

  test('suggestTopics falls back to parsing a plain list when the model ignores JSON', async () => {
    const llm = createLlmService({ client: fakeClient('1. Idea one\n2. Idea two\n3. Idea three'), jsonMode: false });
    const { topics } = await llm.suggestTopics({ niche: 'react', count: 2 });
    expect(topics.map((t) => t.title)).toEqual(['Idea one', 'Idea two']);
  });

  test('generatePost strips a wrapping markdown fence', async () => {
    const llm = createLlmService({ client: fakeClient('```markdown\n## Intro\nHello\n```') });
    const { content } = await llm.generatePost({ title: 'T', length: 'short' });
    expect(content).toBe('## Intro\nHello');
  });

  test('improve in seo mode returns cleaned metadata', async () => {
    const llm = createLlmService({
      client: fakeClient('{"metaDescription":"Desc","titleSuggestions":["T1"],"tags":["React","JS"]}'),
    });
    const { seo } = await llm.improve({ content: 'x'.repeat(50), mode: 'seo' });
    expect(seo).toEqual({ metaDescription: 'Desc', titleSuggestions: ['T1'], tags: ['react', 'js'] });
  });

  test('empty model output becomes a 502', async () => {
    const llm = createLlmService({ client: fakeClient('   ') });
    await expect(llm.generatePost({ title: 'T' })).rejects.toMatchObject({ statusCode: 502 });
  });

  test('streamPost yields deltas from the stream', async () => {
    async function* chunks() {
      yield { choices: [{ delta: { content: 'Hel' } }] };
      yield { choices: [{ delta: {} }] };
      yield { choices: [{ delta: { content: 'lo' } }] };
    }
    const client = { chat: { completions: { create: async () => chunks() } } };
    const llm = createLlmService({ client });
    let out = '';
    for await (const d of llm.streamPost({ title: 'T' })) out += d;
    expect(out).toBe('Hello');
  });
});
