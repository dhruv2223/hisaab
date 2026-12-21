import * as expenseService from '../services/expense.service.js';

export async function list(req, res) {
  const data = await expenseService.listExpenses(req.group, req.validatedQuery);
  res.json({ data });
}

export async function get(req, res) {
  const expense = await expenseService.getExpense(req.group, req.params.expenseId);
  res.json({ data: { expense } });
}

export async function create(req, res) {
  const expense = await expenseService.createExpense(req.group, req.user.id, req.body);
  res.status(201).json({ data: { expense } });
}

export async function update(req, res) {
  const expense = await expenseService.updateExpense(req.group, req.params.expenseId, req.body);
  res.json({ data: { expense } });
}

export async function remove(req, res) {
  await expenseService.deleteExpense(req.group, req.params.expenseId);
  res.status(204).end();
}
