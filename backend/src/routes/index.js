import { Router } from 'express';
import authRoutes from './auth.js';
import wildlifeRoutes from './wildlife.js';
import favouriteRoutes from './favourites.js';

const router = Router();
router.use('/auth', authRoutes);
router.use('/favourites', favouriteRoutes);
router.use('/', wildlifeRoutes); // /categories and /animals/*

export default router;
