import ApiError from '../utils/ApiError.js';

/**
 * Validates req.body, req.query and req.params against Zod schemas.
 *
 * On success, req.body and req.params are replaced with the parsed values and the
 * parsed query is stored on req.validatedQuery (req.query is a read-only getter in
 * Express 5). On failure it throws a 400 VALIDATION_ERROR listing every issue.
 *
 * Attach it to a route (router.post('/:id', validate(...), handler)), not with
 * router.use, so the replaced req.params reaches the handler.
 */
export default function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    const details = [];
    const results = {};

    for (const [location, schema] of [
      ['body', body],
      ['query', query],
      ['params', params],
    ]) {
      if (!schema) continue;
      const result = schema.safeParse(req[location]);
      if (result.success) {
        results[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({
            path: issue.path.length ? issue.path.join('.') : location,
            message: issue.message,
          });
        }
      }
    }

    if (details.length) {
      throw ApiError.badRequest('Request validation failed', { code: 'VALIDATION_ERROR', details });
    }

    if ('body' in results) req.body = results.body;
    if ('params' in results) req.params = results.params;
    if ('query' in results) req.validatedQuery = results.query;

    next();
  };
}
