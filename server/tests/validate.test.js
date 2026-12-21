import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import validate from '../src/middleware/validate.js';
import errorHandler from '../src/middleware/errorHandler.js';

const expenseSchema = z.object({
  name: z.string().trim().min(1),
  amount: z.coerce.number().positive(),
});

function buildApp() {
  const app = express();
  app.use(express.json());

  app.post('/expenses', validate({ body: expenseSchema }), (req, res) => {
    res.status(201).json({ data: req.body });
  });

  app.get(
    '/groups/:id',
    validate({
      params: z.object({ id: z.coerce.number().int() }),
      query: z.object({ page: z.coerce.number().int().default(1) }),
    }),
    (req, res) => {
      res.json({ data: { params: req.params, query: req.validatedQuery } });
    },
  );

  app.use(errorHandler);
  return app;
}

describe('validate middleware', () => {
  const app = buildApp();

  it('passes a valid body and replaces it with the parsed value', async () => {
    const res = await request(app)
      .post('/expenses')
      .send({ name: '  Asha  ', amount: '12.5', extra: 1 });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ name: 'Asha', amount: 12.5 });
  });

  it('returns 400 VALIDATION_ERROR listing each failing field', async () => {
    const res = await request(app).post('/expenses').send({ name: '', amount: -1 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'amount']));
    for (const detail of res.body.error.details) {
      expect(typeof detail.message).toBe('string');
    }
  });

  it('puts parsed params on req.params and the parsed query on req.validatedQuery', async () => {
    const res = await request(app).get('/groups/42?page=3');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ params: { id: 42 }, query: { page: 3 } });
  });
});
