import mongoose from 'mongoose';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Central error handler. Every thrown error / next(err) ends up here, so the
 * response format is always { error: { message, details? } } and stack traces
 * never leak to clients in production.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err?.code === 11000) {
    // Mongo duplicate key (unique index)
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `${field} already exists`;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body too large';
  }

  // Expected (operational) errors are ApiErrors; anything else is a bug worth a stack trace.
  const unexpected = status >= 500 && !(err instanceof ApiError);
  if (unexpected) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
    if (env.isProd) message = 'Internal server error';
  }

  // If a streaming response already started we cannot send JSON any more.
  if (res.headersSent) return res.end();

  return res.status(status).json({
    error: {
      message,
      ...(details ? { details } : {}),
      ...(!env.isProd && unexpected ? { stack: err.stack } : {}),
    },
  });
}
