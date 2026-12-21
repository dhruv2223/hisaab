import { findGroupForMember } from '../services/group.service.js';
import ApiError from '../utils/ApiError.js';
import { objectId } from '../validators/common.js';

/**
 * For every /api/groups/:groupId/... route: loads the group into req.group,
 * but only if the logged-in user is a member. Runs after requireAuth.
 */
export async function loadGroup(req, res, next) {
  const { groupId } = req.params;
  if (!objectId.safeParse(groupId).success) {
    throw ApiError.badRequest('Invalid group id', {
      code: 'INVALID_ID',
      details: [{ path: 'groupId', message: 'must be a valid id' }],
    });
  }
  req.group = await findGroupForMember(groupId, req.user.id);
  next();
}
