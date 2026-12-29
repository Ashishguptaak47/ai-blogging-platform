import { Router } from 'express';
import { z } from 'zod';
import * as posts from '../controllers/post.controller.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { validate, objectId } from '../middleware/validate.js';
import { listPostsQuery, createPostBody, updatePostBody } from '../validators/schemas.js';

const router = Router();
const idParams = validate({ params: z.object({ id: objectId }) });

// NOTE: static paths (/mine, /tags, /id/:id) must be declared before /:slug
router.get('/', validate({ query: listPostsQuery }), posts.listPosts);
router.get('/mine', requireAuth, validate({ query: listPostsQuery }), posts.listMyPosts);
router.get('/tags', posts.popularTags);
router.get('/id/:id', requireAuth, idParams, posts.getPostForEdit);
router.get('/:slug', optionalAuth, posts.getPost);

router.post('/', requireAuth, validate({ body: createPostBody }), posts.createPost);
router.patch('/:id', requireAuth, idParams, validate({ body: updatePostBody }), posts.updatePost);
router.delete('/:id', requireAuth, idParams, posts.deletePost);

export default router;
