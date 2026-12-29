import mongoose from 'mongoose';
import { slugify, randomSuffix } from '../utils/slugify.js';
import { readingTime, makeExcerpt } from '../utils/text.js';

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    content: { type: String, required: true, maxlength: 100_000 }, // Markdown
    excerpt: { type: String, maxlength: 300 },
    metaDescription: { type: String, maxlength: 160 },
    tags: {
      type: [{ type: String, lowercase: true, trim: true, maxlength: 30 }],
      validate: [(arr) => arr.length <= 10, 'A post can have at most 10 tags'],
      index: true, // multikey index -> fast tag filtering
    },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    aiGenerated: { type: Boolean, default: false },
    readingTime: { type: Number, default: 1 }, // minutes
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

// Full-text search over title, tags and body. Weights make title matches rank higher.
postSchema.index(
  { title: 'text', tags: 'text', content: 'text' },
  { weights: { title: 10, tags: 5, content: 1 }, name: 'post_text_search' }
);

// Compound index that serves the public feed query: published posts, newest first.
postSchema.index({ status: 1, publishedAt: -1 });

// Derived fields are computed on the server so the client can never fake them.
postSchema.pre('validate', function deriveFields() {
  if (!this.slug && this.title) {
    this.slug = `${slugify(this.title)}-${randomSuffix()}`;
  }
  if (this.isModified('content')) {
    this.readingTime = readingTime(this.content);
    // regenerate the excerpt unless the author explicitly provided one in this save
    if (!this.excerpt || !this.isModified('excerpt')) this.excerpt = makeExcerpt(this.content);
  }
  if (this.isModified('status') && this.status === 'published' && !this.publishedAt) {
    this.publishedAt = new Date();
  }
});

postSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Post', postSchema);
