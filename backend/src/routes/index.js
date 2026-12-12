import { Router } from 'express';
import authRoutes from './auth.js';
import wildlifeRoutes from './wildlife.js';
import favouriteRoutes from './favourites.js';
import uploadRoutes from './uploads.js';
import observationRoutes from './observations.js';
import adminRoutes from './admin.js';

const router = Router();
router.use('/auth', authRoutes);
router.use('/favourites', favouriteRoutes);
router.use('/uploads', uploadRoutes);
router.use('/observations', observationRoutes);
router.use('/admin', adminRoutes);
router.use('/', wildlifeRoutes); // /categories and /animals/*

export default router;
