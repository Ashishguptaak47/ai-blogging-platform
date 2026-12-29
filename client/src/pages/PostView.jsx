import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { postsApi } from '../api/client';
import Markdown from '../components/Markdown';
import Spinner from '../components/Spinner';
import { formatDate } from '../components/PostCard';

export default function PostView() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ post: null, isOwner: false, error: '' });

  useEffect(() => {
    setState({ post: null, isOwner: false, error: '' });
    postsApi
      .bySlug(slug)
      .then(({ post, isOwner }) => {
        setState({ post, isOwner, error: '' });
        document.title = `${post.title} - Inkwell AI`;
      })
      .catch((e) => setState({ post: null, isOwner: false, error: e.message }));
  }, [slug]);

  async function handleDelete() {
    if (!window.confirm('Delete this post permanently?')) return;
    await postsApi.remove(state.post.id);
    navigate('/dashboard');
  }

  if (state.error) return <p className="error center">{state.error}</p>;
  if (!state.post) return <Spinner />;

  const { post, isOwner } = state;
  return (
    <article className="post-view">
      {post.status === 'draft' && <p className="badge">Draft - only you can see this</p>}
      <h1>{post.title}</h1>
      <p className="muted">
        By {post.author?.name} &middot; {formatDate(post.publishedAt || post.createdAt)} &middot; {post.readingTime} min read
        {post.aiGenerated && <span className="badge badge-ai">AI-assisted</span>}
      </p>
      {isOwner && (
        <div className="row">
          <Link to={`/editor/${post.id}`} className="btn btn-secondary btn-sm">
            Edit
          </Link>
          <button className="btn btn-danger btn-sm" onClick={handleDelete}>
            Delete
          </button>
        </div>
      )}
      <Markdown>{post.content}</Markdown>
      {post.tags?.length > 0 && (
        <div className="tags">
          {post.tags.map((t) => (
            <Link key={t} to={`/?tag=${encodeURIComponent(t)}`} className="tag">
              #{t}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
