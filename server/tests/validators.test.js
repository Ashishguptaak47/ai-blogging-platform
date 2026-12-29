import { createPostBody, updatePostBody, registerBody, listPostsQuery } from '../src/validators/schemas.js';

describe('post validators', () => {
  test('create applies defaults and normalises tags', () => {
    const out = createPostBody.parse({ title: 'Hello world', content: 'Body', tags: ['React', ' react ', 'Node'] });
    expect(out.status).toBe('draft');
    expect(out.aiGenerated).toBe(false);
    expect(out.tags).toEqual(['react', 'node']);
  });

  test('update does NOT inject defaults (regression: partial() keeps defaults)', () => {
    const out = updatePostBody.parse({ title: 'Only the title' });
    expect(out).toEqual({ title: 'Only the title' });
  });

  test('update rejects an empty body', () => {
    expect(updatePostBody.safeParse({}).success).toBe(false);
  });

  test('unknown fields such as author are stripped (no mass assignment)', () => {
    const out = updatePostBody.parse({ title: 'New title', author: 'someone-else' });
    expect(out.author).toBeUndefined();
  });
});

describe('other validators', () => {
  test('register lowercases email', () => {
    expect(registerBody.parse({ name: 'Ann', email: 'ANN@Example.com', password: 'abc12345' }).email).toBe('ann@example.com');
  });

  test('list query coerces strings to numbers', () => {
    expect(listPostsQuery.parse({ page: '2', limit: '5' })).toMatchObject({ page: 2, limit: 5 });
  });
});
