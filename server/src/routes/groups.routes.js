import { Router } from 'express';
import * as expenseController from '../controllers/expense.controller.js';
import * as groupController from '../controllers/group.controller.js';
import * as settlementController from '../controllers/settlement.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { loadGroup } from '../middleware/loadGroup.js';
import validate from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { expenseSchema, listExpensesQuery } from '../validators/expense.validators.js';
import {
  addMemberSchema,
  createGroupSchema,
  updateGroupSchema,
} from '../validators/group.validators.js';
import { settlementSchema } from '../validators/settlement.validators.js';

const router = Router();
router.use(requireAuth);

router.get('/', groupController.list);
router.post('/', validate({ body: createGroupSchema }), groupController.create);

// Everything under /:groupId runs with req.group loaded, for members only.
const group = Router({ mergeParams: true });
router.use('/:groupId', loadGroup, group);

group.get('/', groupController.get);
group.patch('/', validate({ body: updateGroupSchema }), groupController.update);
group.delete('/', groupController.remove);

group.post('/members', validate({ body: addMemberSchema }), groupController.addMember);
group.delete('/members/:userId', validate({ params: idParams('userId') }), groupController.removeMember);

group.get('/balances', groupController.balances);

group.get('/expenses', validate({ query: listExpensesQuery }), expenseController.list);
group.post('/expenses', validate({ body: expenseSchema }), expenseController.create);
group.get('/expenses/:expenseId', validate({ params: idParams('expenseId') }), expenseController.get);
group.put(
  '/expenses/:expenseId',
  validate({ params: idParams('expenseId'), body: expenseSchema }),
  expenseController.update,
);
group.delete(
  '/expenses/:expenseId',
  validate({ params: idParams('expenseId') }),
  expenseController.remove,
);

group.get('/settlements', settlementController.list);
group.post('/settlements', validate({ body: settlementSchema }), settlementController.create);
group.delete(
  '/settlements/:settlementId',
  validate({ params: idParams('settlementId') }),
  settlementController.remove,
);

export default router;
