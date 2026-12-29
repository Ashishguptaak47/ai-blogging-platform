import { useState } from 'react';
import { aiApi } from '../api/client';

/** Side panel: ask the AI for topic ideas and pick one to start writing. */
export default function TopicPanel({ onPick }) {
  const [niche, setNiche] = useState('');
  const [keywords, setKeywords] = useState('');
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function suggest(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const list = await aiApi.topics({
        niche,
        keywords: keywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        count: 6,
      });
      setTopics(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="card panel">
      <h3>Suggest topics</h3>
      <form onSubmit={suggest} className="stack">
        <input
          placeholder="Niche, e.g. personal finance for students"
          value={niche}
          onChange={(e) => setNiche(e.target.value)}
          required
          minLength={2}
        />
        <input
          placeholder="Keywords (comma separated, optional)"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
        />
        <button className="btn btn-secondary" disabled={loading}>
          {loading ? 'Thinking...' : 'Suggest ideas'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      <ul className="topic-list">
        {topics.map((t) => (
          <li key={t.title}>
            <button type="button" className="topic" onClick={() => onPick(t)}>
              <strong>{t.title}</strong>
              {t.angle && <span className="muted small">{t.angle}</span>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
