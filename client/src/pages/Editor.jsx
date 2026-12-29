import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { aiApi, postsApi } from '../api/client';
import { streamGenerate } from '../api/stream';
import Markdown from '../components/Markdown';
import Spinner from '../components/Spinner';
import TopicPanel from '../components/TopicPanel';

const TONES = ['professional', 'casual', 'friendly', 'technical', 'persuasive', 'educational'];
const EMPTY = { title: '', content: '', tags: '', metaDescription: '', status: 'draft', aiGenerated: false };

export default function Editor() {
  const { id } = useParams(); // present when editing an existing post
  const navigate = useNavigate();

  const [post, setPost] = useState(EMPTY);
  const [loading, setLoading] = useState(Boolean(id));
  const [tab, setTab] = useState('write'); // write | preview
  const [ai, setAi] = useState({ outline: '', tone: 'professional', length: 'medium' });
  const [busy, setBusy] = useState(''); // which AI action is running
  const [message, setMessage] = useState({ type: '', text: '' });
  const [seo, setSeo] = useState(null);
  const abortRef = useRef(null);

  // Load the post when editing.
  useEffect(() => {
    if (!id) {
      setPost(EMPTY);
      return;
    }
    setLoading(true);
    postsApi
      .byId(id)
      .then((p) => setPost({ ...p, tags: p.tags.join(', '), metaDescription: p.metaDescription || '' }))
      .catch((e) => setMessage({ type: 'error', text: e.message }))
      .finally(() => setLoading(false));
  }, [id]);

  // Cancel an in-flight stream if the user leaves the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  const set = (key) => (e) => setPost((p) => ({ ...p, [key]: e.target.value }));
  const flash = (type, text) => setMessage({ type, text });

  // ---------- AI: streaming generation ----------
  async function generate() {
    if (post.title.trim().length < 3) return flash('error', 'Enter a title (or pick a topic) first.');
    if (post.content && !window.confirm('Replace the current content with an AI draft?')) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy('generate');
    setTab('preview'); // watch the article being written
    setPost((p) => ({ ...p, content: '', aiGenerated: true }));
    flash('', '');

    await streamGenerate(
      { title: post.title, outline: ai.outline || undefined, tone: ai.tone, length: ai.length },
      {
        onChunk: (delta) => setPost((p) => ({ ...p, content: p.content + delta })),
        onDone: ({ wordCount }) => flash('success', `Draft generated (${wordCount} words). Review and edit before publishing.`),
        onError: (msg) => flash('error', msg),
      },
      controller.signal
    );
    setBusy('');
    abortRef.current = null;
  }

  function stop() {
    abortRef.current?.abort();
    setBusy('');
    flash('', 'Generation stopped.');
  }

  // ---------- AI: improve / SEO ----------
  async function improve(mode) {
    if (post.content.trim().length < 20) return flash('error', 'Write or generate some content first.');
    setBusy(mode);
    flash('', '');
    try {
      const data = await aiApi.improve({ content: post.content, mode });
      if (mode === 'seo') {
        setSeo(data.seo);
        setPost((p) => ({
          ...p,
          metaDescription: data.seo.metaDescription || p.metaDescription,
          tags: p.tags || data.seo.tags.join(', '),
        }));
      } else {
        setPost((p) => ({ ...p, content: data.content, aiGenerated: true }));
        flash('success', `Content updated (${mode}).`);
      }
    } catch (e) {
      flash('error', e.message);
    } finally {
      setBusy('');
    }
  }

  // ---------- save ----------
  async function save(status) {
    const payload = {
      title: post.title,
      content: post.content,
      tags: post.tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      metaDescription: post.metaDescription || undefined,
      status,
      aiGenerated: post.aiGenerated,
    };
    setBusy('save');
    try {
      const saved = id ? await postsApi.update(id, payload) : await postsApi.create(payload);
      navigate(status === 'published' ? `/post/${saved.slug}` : '/dashboard');
    } catch (e) {
      flash('error', e.details?.map((d) => `${d.field}: ${d.message}`).join('. ') || e.message);
      setBusy('');
    }
  }

  if (loading) return <Spinner />;

  return (
    <div className="editor-layout">
      <section className="editor-main">
        <h1>{id ? 'Edit post' : 'New post'}</h1>

        <input className="title-input" placeholder="Post title" value={post.title} onChange={set('title')} maxLength={160} />

        <div className="card ai-bar">
          <textarea
            rows={2}
            placeholder="Optional outline or key points for the AI (one per line)"
            value={ai.outline}
            onChange={(e) => setAi({ ...ai, outline: e.target.value })}
          />
          <div className="row wrap">
            <select value={ai.tone} onChange={(e) => setAi({ ...ai, tone: e.target.value })} aria-label="Tone">
              {TONES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select value={ai.length} onChange={(e) => setAi({ ...ai, length: e.target.value })} aria-label="Length">
              <option value="short">Short (~600 words)</option>
              <option value="medium">Medium (~1200 words)</option>
              <option value="long">Long (~2000 words)</option>
            </select>
            {busy === 'generate' ? (
              <button className="btn btn-danger" onClick={stop}>
                Stop
              </button>
            ) : (
              <button className="btn btn-primary" onClick={generate} disabled={Boolean(busy)}>
                Generate with AI
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => improve('rewrite')} disabled={Boolean(busy)}>
              {busy === 'rewrite' ? 'Rewriting...' : 'Rewrite'}
            </button>
            <button className="btn btn-ghost" onClick={() => improve('grammar')} disabled={Boolean(busy)}>
              {busy === 'grammar' ? 'Fixing...' : 'Fix grammar'}
            </button>
            <button className="btn btn-ghost" onClick={() => improve('seo')} disabled={Boolean(busy)}>
              {busy === 'seo' ? 'Analysing...' : 'SEO meta'}
            </button>
          </div>
        </div>

        {message.text && <p className={message.type === 'error' ? 'error' : 'notice'}>{message.text}</p>}

        <div className="tabs">
          <button className={tab === 'write' ? 'active' : ''} onClick={() => setTab('write')}>
            Write
          </button>
          <button className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}>
            Preview
          </button>
          <span className="muted small">Markdown supported</span>
        </div>

        {tab === 'write' ? (
          <textarea
            className="content-input"
            placeholder="Write your post in Markdown..."
            value={post.content}
            onChange={set('content')}
            disabled={busy === 'generate'}
          />
        ) : (
          <div className="card preview">
            {post.content ? <Markdown>{post.content}</Markdown> : <p className="muted">Nothing to preview yet.</p>}
            {busy === 'generate' && <span className="cursor" />}
          </div>
        )}

        <div className="grid-2">
          <label>
            Tags (comma separated)
            <input value={post.tags} onChange={set('tags')} placeholder="react, javascript, webdev" />
          </label>
          <label>
            Meta description <span className="muted small">({post.metaDescription.length}/160)</span>
            <input value={post.metaDescription} onChange={set('metaDescription')} maxLength={160} />
          </label>
        </div>

        {seo?.titleSuggestions?.length > 0 && (
          <div className="card">
            <strong>SEO title ideas</strong>
            <ul>
              {seo.titleSuggestions.map((t) => (
                <li key={t}>
                  <button className="link" onClick={() => setPost((p) => ({ ...p, title: t }))}>
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="row">
          <button className="btn btn-secondary" onClick={() => save('draft')} disabled={Boolean(busy)}>
            Save draft
          </button>
          <button className="btn btn-primary" onClick={() => save('published')} disabled={Boolean(busy)}>
            Publish
          </button>
        </div>
      </section>

      <TopicPanel
        onPick={(t) => {
          setPost((p) => ({ ...p, title: t.title, tags: p.tags || t.keywords.join(', ') }));
          if (t.angle) setAi((a) => ({ ...a, outline: a.outline || `Angle: ${t.angle}` }));
        }}
      />
    </div>
  );
}
