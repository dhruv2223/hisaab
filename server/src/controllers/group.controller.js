import * as groupService from '../services/group.service.js';
import { getGroupBalances } from '../services/ledger.service.js';

export async function list(req, res) {
  const groups = await groupService.listGroups(req.user.id);
  res.json({ data: { groups } });
}

export async function create(req, res) {
  const group = await groupService.createGroup(req.user.id, req.body);
  res.status(201).json({ data: { group } });
}

export async function get(req, res) {
  const group = await groupService.getGroupDetails(req.group._id);
  res.json({ data: { group } });
}

export async function update(req, res) {
  const group = await groupService.updateGroup(req.group, req.body);
  res.json({ data: { group } });
}

export async function remove(req, res) {
  await groupService.deleteGroup(req.group, req.user.id);
  res.status(204).end();
}

export async function addMember(req, res) {
  const group = await groupService.addMember(req.group, req.body.email);
  res.status(201).json({ data: { group } });
}

export async function removeMember(req, res) {
  await groupService.removeMember(req.group, req.user.id, req.params.userId);
  res.status(204).end();
}

export async function balances(req, res) {
  const data = await getGroupBalances(req.group);
  res.json({ data });
}
