import { Link } from 'react-router-dom';

export const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';

export default function PostCard({ post, onTagClick }) {
  return (
    <article className="card post-card">
      <Link to={`/post/${post.slug}`} className="post-card-title">
        <h2>{post.title}</h2>
      </Link>
      <p className="muted small">
        {post.author?.name ?? 'Unknown'} &middot; {formatDate(post.publishedAt || post.createdAt)} &middot;{' '}
        {post.readingTime} min read
        {post.aiGenerated && <span className="badge badge-ai">AI-assisted</span>}
      </p>
      {post.excerpt && <p>{post.excerpt}</p>}
      {post.tags?.length > 0 && (
        <div className="tags">
          {post.tags.map((t) => (
            <button key={t} type="button" className="tag" onClick={() => onTagClick?.(t)}>
              #{t}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
