import * as settlementService from '../services/settlement.service.js';

export async function list(req, res) {
  const settlements = await settlementService.listSettlements(req.group);
  res.json({ data: { settlements } });
}

export async function create(req, res) {
  const settlement = await settlementService.createSettlement(req.group, req.user.id, req.body);
  res.status(201).json({ data: { settlement } });
}

export async function remove(req, res) {
  await settlementService.deleteSettlement(req.group, req.params.settlementId);
  res.status(204).end();
}
