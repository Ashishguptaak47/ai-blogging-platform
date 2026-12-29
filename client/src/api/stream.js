import { API_BASE, getToken } from './client';

/**
 * Calls POST /api/ai/generate/stream and reads the Server-Sent Events stream.
 *
 * Why fetch and not EventSource? The browser EventSource API only supports GET
 * and cannot send an Authorization header. fetch + ReadableStream can do both.
 *
 * @param {object}   body        { title, outline, keywords, tone, length }
 * @param {object}   handlers    { onChunk(delta), onDone(meta), onError(message) }
 * @param {AbortSignal} signal   lets the UI cancel the generation
 */
export async function streamGenerate(body, { onChunk, onDone, onError }, signal) {
  let res;
  try {
    res = await fetch(`${API_BASE}/ai/generate/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name !== 'AbortError') onError?.('Network error');
    return;
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    onError?.(data?.error?.message || `Request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // SSE events are separated by a blank line.
      let sep;
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);

        let event = 'message';
        let data = '';
        for (const line of raw.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data) continue;
        const payload = JSON.parse(data);

        if (event === 'chunk') onChunk?.(payload.delta);
        else if (event === 'done') onDone?.(payload);
        else if (event === 'error') onError?.(payload.message);
      }
    }
  } catch (err) {
    if (err.name !== 'AbortError') onError?.('Stream interrupted');
  }
}
