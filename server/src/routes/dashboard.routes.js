import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller.js';
import { requireAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { dashboardQuery } from '../validators/dashboard.validators.js';

const router = Router();

router.get('/', requireAuth, validate({ query: dashboardQuery }), dashboardController.get);

export default router;
