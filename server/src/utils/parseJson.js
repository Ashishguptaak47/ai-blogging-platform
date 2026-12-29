/**
 * LLMs do not always return clean JSON: they may wrap it in ```json fences,
 * add a sentence before it, or return a bare array when we asked for an object.
 * This helper tries progressively looser strategies and returns `fallback`
 * instead of throwing.
 */
export function parseJsonSafe(raw, fallback = null) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;

  const text = String(raw).trim();

  // 1) Plain JSON
  try {
    return JSON.parse(text);
  } catch {
    /* try next strategy */
  }

  // 2) JSON inside a Markdown code fence
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* try next strategy */
    }
  }

  // 3) First {...} or [...] block in the text
  const start = text.search(/[[{]/);
  if (start !== -1) {
    const open = text[start];
    const close = open === '{' ? '}' : ']';
    const end = text.lastIndexOf(close);
    if (end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        /* give up */
      }
    }
  }

  return fallback;
}

/**
 * Last-resort fallback for topic lists: turn "1. Foo\n2. Bar" or "- Foo" into
 * [{ title: 'Foo' }, { title: 'Bar' }].
 */
export function linesToTopics(text = '') {
  return String(text)
    .split('\n')
    .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').replace(/^"|"$/g, '').trim())
    .filter((l) => l.length > 3 && l.length < 200)
    .map((title) => ({ title, angle: '', keywords: [] }));
}
