import { slugify } from '../src/utils/slugify.js';
import { readingTime, wordCount, makeExcerpt, escapeRegex } from '../src/utils/text.js';
import { parseJsonSafe, linesToTopics } from '../src/utils/parseJson.js';
import { stripWrappingFence } from '../src/services/llm.service.js';

describe('slugify', () => {
  test('lowercases, removes symbols and joins with dashes', () => {
    expect(slugify('Hello, World! React & Node 2025')).toBe('hello-world-react-node-2025');
  });
  test('removes accents', () => {
    expect(slugify('Café Déjà Vu')).toBe('cafe-deja-vu');
  });
  test('falls back to "post" for empty results', () => {
    expect(slugify('!!!')).toBe('post');
  });
});

describe('text helpers', () => {
  test('wordCount ignores markdown syntax and code blocks', () => {
    expect(wordCount('## Title\n\nHello **big** world\n\n```js\nconst x = 1;\n```')).toBe(4);
  });
  test('readingTime is at least 1 minute and grows with length', () => {
    expect(readingTime('short')).toBe(1);
    expect(readingTime('word '.repeat(450))).toBe(3);
  });
  test('makeExcerpt cuts on a word boundary', () => {
    const ex = makeExcerpt('alpha beta gamma delta', 12);
    expect(ex).toBe('alpha beta...');
  });
  test('escapeRegex escapes special characters', () => {
    expect(new RegExp(escapeRegex('a.b*c')).test('a.b*c')).toBe(true);
    expect(new RegExp(escapeRegex('a.b')).test('axb')).toBe(false);
  });
});

describe('parseJsonSafe', () => {
  test('parses plain JSON', () => {
    expect(parseJsonSafe('{"a":1}')).toEqual({ a: 1 });
  });
  test('parses JSON inside a markdown fence', () => {
    expect(parseJsonSafe('Sure!\n```json\n{"topics":[{"title":"X"}]}\n```')).toEqual({ topics: [{ title: 'X' }] });
  });
  test('extracts the first JSON block from surrounding text', () => {
    expect(parseJsonSafe('Here you go: [1,2,3] hope it helps')).toEqual([1, 2, 3]);
  });
  test('returns the fallback for garbage', () => {
    expect(parseJsonSafe('not json at all', 'fb')).toBe('fb');
  });
  test('linesToTopics turns a numbered list into topic objects', () => {
    expect(linesToTopics('1. First idea here\n2) Second idea here\n- Third idea here').map((t) => t.title)).toEqual([
      'First idea here',
      'Second idea here',
      'Third idea here',
    ]);
  });
});

describe('stripWrappingFence', () => {
  test('removes a ```markdown wrapper', () => {
    expect(stripWrappingFence('```markdown\n## Hi\ntext\n```')).toBe('## Hi\ntext');
  });
  test('leaves normal markdown untouched', () => {
    expect(stripWrappingFence('## Hi\n```js\nx\n```\nmore')).toBe('## Hi\n```js\nx\n```\nmore');
  });
});
