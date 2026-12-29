import crypto from 'node:crypto';

/** "Hello, World! 2025" -> "hello-world-2025" */
export function slugify(text) {
  return (
    String(text)
      .normalize('NFKD') // split accented chars into base + accent
      .replace(/[\u0300-\u036f]/g, '') // drop the accents
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/[\s-]+/g, '-')
      .slice(0, 80)
      .replace(/^-+|-+$/g, '') || 'post'
  );
}

/** Short random suffix so two posts with the same title get unique slugs. */
export function randomSuffix(bytes = 3) {
  return crypto.randomBytes(bytes).toString('hex');
}
