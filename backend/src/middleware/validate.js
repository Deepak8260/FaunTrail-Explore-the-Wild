import { badRequest } from '../utils/AppError.js';

// validate({ body, query, params }) with Zod schemas. Parsed (trimmed/normalised) values replace the originals.
export function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    const details = [];
    const run = (schema, value, assign) => {
      if (!schema) return;
      const r = schema.safeParse(value ?? {});
      if (r.success) assign(r.data);
      else for (const i of r.error.issues) details.push({ field: i.path.join('.') || '(body)', message: i.message });
    };
    run(body, req.body, (d) => { req.body = d; });
    run(query, req.query, (d) => { req.validatedQuery = d; });
    run(params, req.params, (d) => { req.validatedParams = d; });
    if (details.length) return next(badRequest('Validation failed', 'VALIDATION_ERROR', details));
    return next();
  };
}
