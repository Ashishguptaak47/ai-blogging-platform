import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function signToken(user) {
  // Keep the payload small and non-sensitive: a JWT is only signed, not encrypted.
  return jwt.sign({ sub: user.id ?? user._id.toString(), name: user.name }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: 'HS256',
  });
}

function readToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

function verify(token) {
  // Pin the algorithm so a token signed with "none" or another algorithm is rejected.
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  return { id: payload.sub, name: payload.name };
}

/** Rejects the request with 401 unless a valid Bearer token is present. */
export function requireAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next(ApiError.unauthorized());
  try {
    req.user = verify(token);
    return next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    return next(ApiError.unauthorized(msg));
  }
}

/** Attaches req.user when a valid token is present, but never blocks the request. */
export function optionalAuth(req, _res, next) {
  const token = readToken(req);
  if (token) {
    try {
      req.user = verify(token);
    } catch {
      /* treat as anonymous */
    }
  }
  next();
}
