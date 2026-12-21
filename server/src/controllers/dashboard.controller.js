import { getDashboard } from '../services/dashboard.service.js';

export async function get(req, res) {
  const data = await getDashboard(req.user.id, { timeZone: req.validatedQuery.tz });
  res.json({ data });
}
