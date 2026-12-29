import Post from '../models/Post.js';
import ApiError from '../utils/ApiError.js';
import { escapeRegex } from '../utils/text.js';

const AUTHOR_FIELDS = 'name bio';
// The list view never needs the full Markdown body -> smaller payloads.
const LIST_FIELDS = '-content';

/** Shared pagination + search logic for the public feed and the dashboard. */
async function paginate(filter, { page, limit, q }, { sortByRelevance = true } = {}) {
  const query = { ...filter };
  let projection = LIST_FIELDS;
  let sort = { publishedAt: -1, createdAt: -1 };

  if (q) {
    if (q.length >= 3) {
      // $text uses the text index (stemming, stop words, weighted ranking).
      query.$text = { $search: q };
      if (sortByRelevance) {
        projection = { content: 0, score: { $meta: 'textScore' } };
        sort = { score: { $meta: 'textScore' } };
      }
    } else {
      // Very short queries: simple case-insensitive prefix match on title.
      query.title = { $regex: `^${escapeRegex(q)}`, $options: 'i' };
    }
  }

  const [items, total] = await Promise.all([
    Post.find(query)
      .select(projection)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', AUTHOR_FIELDS)
      .lean(),
    Post.countDocuments(query),
  ]);

  return {
    items: items.map(({ _id, __v, ...rest }) => ({ id: _id.toString(), ...rest })),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/** GET /api/posts  - public feed of published posts */
export async function listPosts(req, res) {
  const { tag, ...opts } = req.valid.query;
  const filter = { status: 'published' };
  if (tag) filter.tags = tag;
  res.json(await paginate(filter, opts));
}

/** GET /api/posts/mine - the logged-in author's posts, drafts included */
export async function listMyPosts(req, res) {
  const { tag, status, ...opts } = req.valid.query;
  const filter = { author: req.user.id };
  if (tag) filter.tags = tag;
  if (status) filter.status = status;
  res.json(await paginate(filter, opts));
}

/** GET /api/posts/tags - most used tags on published posts */
export async function popularTags(_req, res) {
  const tags = await Post.aggregate([
    { $match: { status: 'published' } },
    { $unwind: '$tags' },
    { $group: { _id: '$tags', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 20 },
    { $project: { _id: 0, tag: '$_id', count: 1 } },
  ]);
  res.json({ tags });
}

/** GET /api/posts/:slug - published posts are public; drafts only for their author */
export async function getPost(req, res) {
  const post = await Post.findOne({ slug: req.params.slug }).populate('author', AUTHOR_FIELDS);
  if (!post) throw ApiError.notFound('Post not found');

  const isOwner = req.user && post.author._id.equals(req.user.id);
  // Return 404 (not 403) for someone else's draft so we don't reveal it exists.
  if (post.status !== 'published' && !isOwner) throw ApiError.notFound('Post not found');

  res.json({ post, isOwner: Boolean(isOwner) });
}

/** GET /api/posts/id/:id - load a post for editing (owner only) */
export async function getPostForEdit(req, res) {
  const post = await findOwnedPost(req.params.id, req.user.id);
  res.json({ post });
}

/** POST /api/posts */
export async function createPost(req, res) {
  const post = await Post.create({ ...req.valid.body, author: req.user.id });
  await post.populate('author', AUTHOR_FIELDS);
  res.status(201).json({ post });
}

/** PATCH /api/posts/:id - only the author */
export async function updatePost(req, res) {
  const post = await findOwnedPost(req.params.id, req.user.id);
  // Whitelisted fields only (validated by zod) -> no mass-assignment of author, slug, etc.
  post.set(req.valid.body);
  await post.save(); // runs pre('validate') -> readingTime, publishedAt
  await post.populate('author', AUTHOR_FIELDS);
  res.json({ post });
}

/** DELETE /api/posts/:id - only the author */
export async function deletePost(req, res) {
  const post = await findOwnedPost(req.params.id, req.user.id);
  await post.deleteOne();
  res.status(204).end();
}

async function findOwnedPost(id, userId) {
  const post = await Post.findById(id);
  if (!post) throw ApiError.notFound('Post not found');
  if (!post.author.equals(userId)) throw ApiError.forbidden('Only the author can modify this post');
  return post;
}
