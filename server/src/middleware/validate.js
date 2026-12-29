import { z } from 'zod';
import ApiError from '../utils/ApiError.js';

/**
 * validate({ body, query, params }) -> Express middleware.
 * Parsed (and type-coerced) values are stored on req.valid so controllers never
 * touch raw, unvalidated input. (In Express 5 req.query is read-only, which is
 * why we do not overwrite it.)
 */
export function validate(schemas) {
  return (req, _res, next) => {
    req.valid = req.valid || {};
    for (const key of ['params', 'query', 'body']) {
      if (!schemas[key]) continue;
      const result = schemas[key].safeParse(req[key] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((i) => ({
          field: i.path.join('.') || key,
          message: i.message,
        }));
        return next(ApiError.badRequest('Validation failed', details));
      }
      req.valid[key] = result.data;
    }
    return next();
  };
}

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
