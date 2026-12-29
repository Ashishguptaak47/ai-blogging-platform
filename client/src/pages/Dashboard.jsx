import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { postsApi } from '../api/client';
import Pagination from '../components/Pagination';
import Spinner from '../components/Spinner';
import { formatDate } from '../components/PostCard';

export default function Dashboard() {
  const [status, setStatus] = useState(''); // '' = all
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    postsApi
      .mine({ status: status || undefined, page, limit: 10 })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [status, page]);

  useEffect(load, [load]);

  async function remove(post) {
    if (!window.confirm(`Delete "${post.title}"?`)) return;
    try {
      await postsApi.remove(post.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleStatus(post) {
    try {
      await postsApi.update(post.id, { status: post.status === 'published' ? 'draft' : 'published' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <div className="row space-between">
        <h1>My posts</h1>
        <Link to="/editor" className="btn btn-primary">
          New post
        </Link>
      </div>

      <div className="tabs">
        {['', 'published', 'draft'].map((s) => (
          <button
            key={s || 'all'}
            className={status === s ? 'active' : ''}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
          >
            {s ? s[0].toUpperCase() + s.slice(1) : 'All'}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <Spinner />}
      {data?.items.length === 0 && (
        <p className="muted center">
          No posts yet. <Link to="/editor">Write your first one</Link>.
        </p>
      )}

      {data?.items.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Status</th>
              <th className="hide-sm">Updated</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/post/${p.slug}`}>{p.title}</Link>
                  {p.aiGenerated && <span className="badge badge-ai">AI</span>}
                </td>
                <td>
                  <span className={`badge ${p.status === 'published' ? 'badge-ok' : ''}`}>{p.status}</span>
                </td>
                <td className="hide-sm muted">{formatDate(p.updatedAt)}</td>
                <td className="actions">
                  <Link to={`/editor/${p.id}`} className="btn btn-ghost btn-sm">
                    Edit
                  </Link>
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleStatus(p)}>
                    {p.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => remove(p)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </div>
  );
}
