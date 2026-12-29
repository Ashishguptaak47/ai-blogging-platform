const WORDS_PER_MINUTE = 200;

/** Strip the most common Markdown syntax so we can count words / build excerpts. */
export function stripMarkdown(md = '') {
  return String(md)
    .replace(/```[\s\S]*?```/g, ' ') // code blocks
    .replace(/`[^`]*`/g, ' ') // inline code
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1') // links -> link text
    .replace(/^#{1,6}\s+/gm, '') // headings
    .replace(/[*_>~|-]/g, ' ') // emphasis, quotes, tables, list markers
    .replace(/\s+/g, ' ')
    .trim();
}

export function wordCount(md = '') {
  const text = stripMarkdown(md);
  return text ? text.split(' ').length : 0;
}

/** Estimated reading time in whole minutes (minimum 1). */
export function readingTime(md = '') {
  return Math.max(1, Math.ceil(wordCount(md) / WORDS_PER_MINUTE));
}

export function makeExcerpt(md = '', maxLen = 200) {
  const text = stripMarkdown(md);
  if (text.length <= maxLen) return text;
  return `${text.slice(0, text.lastIndexOf(' ', maxLen))}...`;
}

/** Escape user input before using it inside a RegExp. */
export function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
