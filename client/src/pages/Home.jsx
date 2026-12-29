import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { postsApi } from '../api/client';
import PostCard from '../components/PostCard';
import Pagination from '../components/Pagination';
import Spinner from '../components/Spinner';

/**
 * Public feed. Search text, tag and page live in the URL query string, so a
 * filtered view can be bookmarked/shared and the back button works.
 */
export default function Home() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const tag = params.get('tag') || '';
  const page = Number(params.get('page')) || 1;

  const [search, setSearch] = useState(q);
  const [data, setData] = useState(null);
  const [tags, setTags] = useState([]);
  const [error, setError] = useState('');

  const update = (patch) => {
    const next = { q, tag, page: String(page), ...patch };
    // drop empty values so the URL stays clean
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v && v !== '1')));
  };

  // Debounce: only search 400ms after the user stops typing.
  useEffect(() => {
    const id = setTimeout(() => {
      if (search !== q) update({ q: search, page: '1' });
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    let cancelled = false; // ignore responses that arrive after the filters changed
    setData(null);
    setError('');
    postsApi
      .list({ q: q || undefined, tag: tag || undefined, page, limit: 8 })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [q, tag, page]);

  useEffect(() => {
    postsApi.tags().then(setTags).catch(() => {});
  }, []);

  return (
    <div className="home">
      <section className="hero">
        <h1>Ideas worth reading, written faster with AI.</h1>
        <p className="muted">Discover posts from the community, or start writing with AI topic ideas and drafts.</p>
        <input
          className="search"
          type="search"
          placeholder="Search posts..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search posts"
        />
      </section>

      {tags.length > 0 && (
        <div className="tags tag-bar">
          <button className={`tag ${!tag ? 'active' : ''}`} onClick={() => update({ tag: '', page: '1' })}>
            All
          </button>
          {tags.map((t) => (
            <button
              key={t.tag}
              className={`tag ${tag === t.tag ? 'active' : ''}`}
              onClick={() => update({ tag: t.tag, page: '1' })}
            >
              #{t.tag} <span className="muted">({t.count})</span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {!data && !error && <Spinner />}
      {data && data.items.length === 0 && <p className="muted center">No posts found.</p>}

      <div className="post-list">
        {data?.items.map((p) => (
          <PostCard key={p.id} post={p} onTagClick={(t) => update({ tag: t, page: '1' })} />
        ))}
      </div>

      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => update({ page: String(p) })} />}
    </div>
  );
}
