# Inkwell AI - AI-Powered Blogging Platform

A full-stack **MERN** (MongoDB, Express, React, Node.js) blogging platform with integrated **LLM APIs**.
Authors can get AI topic ideas for a niche, generate a complete Markdown article from a title/outline
(streamed live, word by word), rewrite or proofread their text, and generate SEO metadata - then edit,
save as draft and publish.

> Works with **OpenAI** or any **OpenAI-compatible** provider (OpenRouter, Groq, Together, local Ollama)
> by changing three environment variables.

---

## Features

**Blogging**
- Register / login with JWT authentication (passwords hashed with bcrypt)
- Create, edit, delete posts written in Markdown, with live preview
- Draft / published workflow; drafts are visible only to their author
- Public feed with **full-text search**, **tag filtering** and **pagination**
- Auto-generated unique slugs, excerpts and reading time
- "My Posts" dashboard with status filter, publish/unpublish, edit, delete

**AI (LLM) features**
- **Topic suggestions** - niche + keywords -> N structured topic ideas (title, angle, keywords)
- **Generate post** - title + optional outline, tone and length -> full Markdown article
- **Streaming generation** - Server-Sent Events, the article appears as it is written, with a Stop button
- **Improve** - rewrite, fix grammar, expand or shorten existing content
- **SEO assistant** - meta description, SEO title ideas and tags as structured JSON

**Production concerns**
- Input validation with zod on every route, centralized error handling
- helmet security headers, CORS whitelist, request body size limit
- Rate limiting: global, strict on auth, per-user on AI endpoints (cost control)
- LLM timeouts, automatic retries with backoff, safe JSON parsing with fallbacks
- Health check endpoint, graceful shutdown, Docker Compose setup
- Jest + Supertest tests with the LLM mocked (no API key needed)

---

## Tech stack

| Layer      | Technology                                                                 |
|------------|----------------------------------------------------------------------------|
| Frontend   | React 19, Vite, React Router, axios, react-markdown + remark-gfm            |
| Backend    | Node.js, Express 5 (ES modules)                                             |
| Database   | MongoDB with Mongoose ODM                                                   |
| AI         | `openai` SDK -> OpenAI or any OpenAI-compatible Chat Completions API        |
| Auth       | JSON Web Tokens (jsonwebtoken), bcryptjs                                    |
| Security   | helmet, cors, express-rate-limit, zod                                       |
| Testing    | Jest, Supertest                                                             |
| DevOps     | Docker, Docker Compose, Nginx                                               |

---

## Architecture

```
 ┌──────────────────────────── Browser (React SPA, Vite) ─────────────────────────────┐
 │  Pages: Home · PostView · Login/Register · Editor (+TopicPanel) · Dashboard         │
 │  AuthContext (user state)   axios instance (JWT interceptor)   fetch SSE reader     │
 └───────────────────────────────────────┬────────────────────────────────────────────┘
                                         │  HTTPS  /api/*   (JSON, or text/event-stream)
                                         ▼
 ┌──────────────────────────────── Express API (Node.js) ──────────────────────────────┐
 │ helmet → cors → express.json(200kb) → morgan → rate limit                           │
 │                                                                                     │
 │  /api/auth   ─► authLimiter ─► zod validate ─► auth.controller                       │
 │  /api/posts  ─► (requireAuth/optionalAuth) ─► zod validate ─► post.controller        │
 │  /api/ai     ─► requireAuth ─► aiLimiter(per user) ─► zod ─► ai.controller            │
 │                                                              │                      │
 │                                         llm.service (openai SDK: timeout, retries,  │
 │                                         JSON mode, safe parsing, error mapping)      │
 │  errorHandler (single JSON error format)                     │                      │
 └──────────────┬───────────────────────────────────────────────┼──────────────────────┘
                │ Mongoose                                      │ HTTPS
                ▼                                               ▼
       ┌──────────────────┐                     ┌────────────────────────────────┐
       │  MongoDB         │                     │ LLM provider (OpenAI /         │
       │  users, posts    │                     │ OpenRouter / Groq / Ollama...) │
       │  text + compound │                     └────────────────────────────────┘
       │  indexes         │
       └──────────────────┘
```

### Request flow - streaming AI generation

```
Editor "Generate with AI"
  │ fetch POST /api/ai/generate/stream  {title, outline, tone, length}
  │ Authorization: Bearer <JWT>
  ▼
requireAuth (verify JWT, HS256)  →  aiLimiter (30 req / 15 min / user)  →  zod validation
  ▼
ai.controller.generateStream
  ├─ res.writeHead(200, text/event-stream, no-cache, X-Accel-Buffering: no)
  ├─ AbortController tied to res 'close'   (user clicks Stop / closes tab → upstream call aborted)
  └─ for await (delta of llm.streamPost(...))          ◄── openai SDK, stream: true
         res.write("event: chunk\ndata: {\"delta\":\"...\"}\n\n")
     res.write("event: done\ndata: {\"wordCount\": N}\n\n")   (or event: error)
  ▼
Browser: ReadableStream reader splits on blank lines, parses each event,
         appends delta to the editor content → live Markdown preview
User reviews/edits → Save draft / Publish → POST or PATCH /api/posts
```

---

## API reference

All responses are JSON. Errors always look like `{ "error": { "message": "...", "details": [...] } }`.
🔒 = requires `Authorization: Bearer <token>`.

| Method | Endpoint                     | Auth | Description                                                               |
|--------|------------------------------|------|---------------------------------------------------------------------------|
| GET    | `/api/health`                |      | Status, uptime, DB state, whether AI is configured                        |
| POST   | `/api/auth/register`         |      | `{name, email, password}` → `{token, user}`                               |
| POST   | `/api/auth/login`            |      | `{email, password}` → `{token, user}`                                     |
| GET    | `/api/auth/me`               | 🔒   | Current user                                                              |
| GET    | `/api/posts`                 |      | Published posts. Query: `page`, `limit` (≤50), `q` (search), `tag`        |
| GET    | `/api/posts/tags`            |      | Top 20 tags with counts (aggregation pipeline)                            |
| GET    | `/api/posts/mine`            | 🔒   | Your posts incl. drafts. Query: `page`, `limit`, `q`, `tag`, `status`     |
| GET    | `/api/posts/id/:id`          | 🔒   | Load your post by id (for editing)                                        |
| GET    | `/api/posts/:slug`           | opt. | Single post. Drafts only visible to their author                          |
| POST   | `/api/posts`                 | 🔒   | Create `{title, content, tags[], status, metaDescription?, aiGenerated?}` |
| PATCH  | `/api/posts/:id`             | 🔒   | Partial update - author only (403 otherwise)                              |
| DELETE | `/api/posts/:id`             | 🔒   | Delete - author only → 204                                                |
| POST   | `/api/ai/topics`             | 🔒   | `{niche, keywords[]?, audience?, count(1-10)}` → `{topics:[{title, angle, keywords}]}` |
| POST   | `/api/ai/generate`           | 🔒   | `{title, outline?, keywords[]?, tone, length}` → `{content, wordCount}`   |
| POST   | `/api/ai/generate/stream`    | 🔒   | Same body, Server-Sent Events: `chunk` / `done` / `error`                 |
| POST   | `/api/ai/improve`            | 🔒   | `{content, mode: rewrite\|grammar\|expand\|shorten\|seo}` → `{content}` or `{seo}` |

`tone`: professional, casual, friendly, technical, persuasive, educational.
`length`: short (~600 words), medium (~1200), long (~2000).

---

## Data models

**User**
| Field     | Type     | Notes                                       |
|-----------|----------|---------------------------------------------|
| name      | String   | required, ≤ 60                              |
| email     | String   | required, unique index, lowercase           |
| password  | String   | bcrypt hash (12 rounds), `select: false`    |
| bio       | String   | optional                                    |
| createdAt / updatedAt | Date | `timestamps: true`                  |

**Post**
| Field           | Type      | Notes                                                       |
|-----------------|-----------|-------------------------------------------------------------|
| title           | String    | required, ≤ 160                                             |
| slug            | String    | unique, `slugify(title)-<6 hex chars>`, stable on edit      |
| content         | String    | Markdown, ≤ 100k chars                                      |
| excerpt         | String    | auto-generated from content                                 |
| metaDescription | String    | ≤ 160 (SEO)                                                 |
| tags            | [String]  | lowercase, de-duplicated, ≤ 10, multikey index              |
| status          | String    | `draft` \| `published`                                      |
| author          | ObjectId  | ref `User`, indexed                                         |
| aiGenerated     | Boolean   | true if AI was used to write/rewrite                        |
| readingTime     | Number    | minutes, computed server-side (200 wpm)                     |
| publishedAt     | Date      | set the first time the post is published                    |
| createdAt / updatedAt | Date | timestamps                                                |

Indexes: text index on `title (weight 10)`, `tags (5)`, `content (1)`; compound `{status: 1, publishedAt: -1}` for the feed; `author`; unique `slug`.

---

## Getting started

### Prerequisites
- Node.js 18+ (20+ recommended)
- MongoDB - local (`mongod`) or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster
- An API key for OpenAI or an OpenAI-compatible provider (only needed for AI features)

### 1. Backend
```bash
cd server
cp .env.example .env        # then edit MONGODB_URI, JWT_SECRET, LLM_API_KEY
npm install
npm run dev                 # http://localhost:5000/api/health
```

### 2. Frontend
```bash
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
```

### 3. Or everything with Docker
```bash
cp server/.env.example server/.env   # set JWT_SECRET and LLM_API_KEY
docker compose up --build            # http://localhost:8080
```

### Environment variables (server)

| Variable                  | Default                               | Description                                     |
|---------------------------|---------------------------------------|-------------------------------------------------|
| `PORT`                    | 5000                                  | API port                                        |
| `MONGODB_URI`             | mongodb://127.0.0.1:27017/ai_blog     | Local or Atlas connection string                |
| `JWT_SECRET`              | dev value (required in production)    | Secret used to sign tokens                      |
| `JWT_EXPIRES_IN`          | 7d                                    | Token lifetime                                  |
| `CORS_ORIGINS`            | http://localhost:5173                 | Comma-separated allowed origins                 |
| `LLM_API_KEY`             | -                                     | Provider key; AI routes return 503 without it   |
| `LLM_BASE_URL`            | OpenAI                                | e.g. `https://openrouter.ai/api/v1`             |
| `LLM_MODEL`               | gpt-4o-mini                           | Any chat model the provider offers              |
| `LLM_TIMEOUT_MS`          | 60000                                 | Per-request timeout                             |
| `LLM_MAX_RETRIES`         | 2                                     | Retries with exponential backoff                |
| `LLM_JSON_MODE`           | true                                  | Use `response_format: json_object`              |
| `AI_RATE_LIMIT_PER_15_MIN`| 30                                    | AI calls per user per 15 minutes                |

### Scripts

| Location | Command         | What it does                          |
|----------|-----------------|---------------------------------------|
| server   | `npm run dev`   | Start API with auto-restart (`node --watch`) |
| server   | `npm start`     | Start API (production)                |
| server   | `npm test`      | Run Jest + Supertest tests            |
| client   | `npm run dev`   | Vite dev server with HMR              |
| client   | `npm run build` | Production build to `client/dist`     |
| client   | `npm run preview` | Serve the production build locally  |

---

## Project structure

```
ai-blogging-platform/
├── server/
│   ├── src/
│   │   ├── app.js                 # builds the Express app (middleware, routes, errors)
│   │   ├── server.js              # connects DB, starts HTTP server, graceful shutdown
│   │   ├── config/                # env.js (zod-validated config), db.js (Mongoose)
│   │   ├── models/                # User.js, Post.js
│   │   ├── middleware/            # auth.js, validate.js, rateLimiters.js, errorHandler.js
│   │   ├── validators/schemas.js  # zod schemas for every request
│   │   ├── controllers/           # auth, post, ai
│   │   ├── routes/                # auth, post, ai routers
│   │   ├── services/              # llm.service.js (OpenAI SDK), prompts.js
│   │   └── utils/                 # ApiError, slugify, text helpers, safe JSON parsing
│   └── tests/                     # Jest + Supertest
├── client/
│   └── src/
│       ├── api/                   # axios client + interceptors, SSE stream reader
│       ├── context/AuthContext.jsx
│       ├── components/            # Navbar, PostCard, Pagination, TopicPanel, Markdown...
│       ├── pages/                 # Home, PostView, Login, Register, Editor, Dashboard
│       └── styles/global.css
└── docker-compose.yml
```

---

## Security notes

- **Passwords** are hashed with bcrypt (12 salt rounds) and never returned (`select: false` + `toJSON` transform).
- **JWT** signed with HS256, algorithm pinned on verify, short payload (user id + name only), expiry configurable.
- **Login** returns the same error for unknown email and wrong password (no account enumeration) and is rate limited.
- **Authorization**: only the author can update/delete a post (403); other users' drafts return 404 so their existence is not revealed.
- **Validation**: zod whitelists fields, so clients cannot set `author`, `slug` or `readingTime` (no mass assignment).
- **NoSQL injection**: validated types are plain strings/numbers, and search text is regex-escaped.
- **XSS**: Markdown is rendered with react-markdown, which does not render raw HTML.
- **Prompt injection**: user input is wrapped in delimiters and the system prompt tells the model to treat it as data; the model output is only ever displayed as Markdown, never executed.
- **Cost / abuse control**: AI endpoints require login and are rate limited per user; streams are aborted when the client disconnects.
- **Headers & limits**: helmet, CORS whitelist, 200 kb JSON body limit, `x-powered-by` disabled.
- **Secrets** live in `.env` (git-ignored); `.env.example` contains no real keys.

> Trade-off: the JWT is stored in `localStorage` for simplicity. An httpOnly, SameSite cookie plus a
> refresh-token flow would protect the token better against XSS.

---

## Testing

```bash
cd server && npm test
```

- `tests/api.test.js` - HTTP tests with Supertest: health, 404, malformed JSON, validation errors,
  JWT checks, all AI endpoints (including the SSE stream) with a **fake LLM injected** into `createApp()`.
- `tests/llm.service.test.js` - LLM service with a fake OpenAI client: JSON mode, fallback parsing,
  fence stripping, empty responses, streaming.
- `tests/validators.test.js`, `tests/utils.test.js` - zod schemas, slugify, reading time, safe JSON parsing.

---

## Future work

- httpOnly cookie auth with refresh tokens; email verification and password reset
- Comments, likes, bookmarks and author profiles
- Image uploads (S3 / Cloudinary) and AI-generated cover images
- Cache the public feed in Redis; cursor-based pagination for very large collections
- Move long AI jobs to a queue (BullMQ) and store token usage per user for quotas/billing
- Retrieval-augmented generation (RAG) over the author's previous posts to keep a consistent voice
- Atlas Search for typo-tolerant search and autocomplete
- Server-side rendering / pre-rendering for better SEO of public posts
- CI pipeline (GitHub Actions) running tests and building Docker images

---

## License

[MIT](LICENSE) © Ashish Gupta
