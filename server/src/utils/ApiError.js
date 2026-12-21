export default class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Bad request', { code = 'BAD_REQUEST', details } = {}) {
    return new ApiError(400, code, message, details);
  }

  static unauthorized(message = 'Authentication required', { code = 'UNAUTHORIZED', details } = {}) {
    return new ApiError(401, code, message, details);
  }

  static forbidden(message = 'You do not have permission to do this', { code = 'FORBIDDEN', details } = {}) {
    return new ApiError(403, code, message, details);
  }

  static notFound(message = 'Resource not found', { code = 'NOT_FOUND', details } = {}) {
    return new ApiError(404, code, message, details);
  }

  static conflict(message = 'Conflict', { code = 'CONFLICT', details } = {}) {
    return new ApiError(409, code, message, details);
  }
}
