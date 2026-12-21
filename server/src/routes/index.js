import { Router } from 'express';
import healthRouter from './health.routes.js';
import authRouter from './auth.routes.js';
import dashboardRouter from './dashboard.routes.js';
import groupsRouter from './groups.routes.js';

const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/groups', groupsRouter);
router.use('/dashboard', dashboardRouter);

export default router;
