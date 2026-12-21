import ApiError from '../utils/ApiError.js';

export default function notFound(req) {
  throw ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`);
}
