import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';

// body-parser error types that get a specific code; other 4xx errors use BAD_REQUEST.
const CLIENT_ERROR_TYPES = {
  'entity.parse.failed': { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
  'entity.too.large': { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
  'charset.unsupported': { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request charset' },
  'encoding.unsupported': { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request encoding' },
};

function toResponse(err) {
  if (err instanceof ApiError) {
    return { status: err.statusCode, code: err.code, message: err.message, details: err.details };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'INVALID_ID', message: `Invalid ${err.path}` };
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? err.keyPattern ?? {})[0] ?? 'value';
    const message = `${field} already exists`;
    return { status: 409, code: 'DUPLICATE', message, details: [{ path: field, message }] };
  }

  if (err?.type === 'entity.parse.failed') {
    return { status: 400, ...CLIENT_ERROR_TYPES['entity.parse.failed'] };
  }

  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    const known = CLIENT_ERROR_TYPES[err.type];
    return known ? { status, ...known } : { status, code: 'BAD_REQUEST', message: 'Bad request' };
  }

  return null;
}

export default function errorHandler(err, req, res, _next) {
  if (res.headersSent) {
    return _next(err);
  }

  let response = toResponse(err);
  if (!response) {
    console.error(err);
    response = { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' };
  }

  const { status, code, message, details } = response;
  const error = { code, message };
  if (Array.isArray(details) && details.length) {
    error.details = details;
  }

  res.status(status).json({ error });
}
