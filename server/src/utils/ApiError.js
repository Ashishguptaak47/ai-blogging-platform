/**
 * An error that carries an HTTP status code. Throw it anywhere in a request
 * handler and the central error handler turns it into a JSON response.
 */
export default class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(msg = 'Bad request', details) {
    return new ApiError(400, msg, details);
  }

  static unauthorized(msg = 'Authentication required') {
    return new ApiError(401, msg);
  }

  static forbidden(msg = 'You are not allowed to do this') {
    return new ApiError(403, msg);
  }

  static notFound(msg = 'Not found') {
    return new ApiError(404, msg);
  }

  static conflict(msg = 'Conflict') {
    return new ApiError(409, msg);
  }

  static badGateway(msg = 'Upstream service failed') {
    return new ApiError(502, msg);
  }

  static unavailable(msg = 'Service unavailable') {
    return new ApiError(503, msg);
  }
}
