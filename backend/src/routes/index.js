import { Router } from 'express';
import authRoutes from './auth.js';

// Feature routers are mounted here.
const router = Router();
router.use('/auth', authRoutes);

export default router;
