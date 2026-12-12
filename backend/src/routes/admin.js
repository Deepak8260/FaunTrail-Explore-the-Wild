import { Router } from 'express';
import * as controller from '../controllers/observationController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import { adminListQuery, reviewSchema } from '../validators/observations.js';

const router = Router();

// Enforced on the server for every admin route; hiding links in the frontend is not security.
router.use(authenticate, requireRole('admin'));
router.get('/observations', validate({ query: adminListQuery }), controller.adminList);
router.patch('/observations/:id/review', validate({ params: idParam, body: reviewSchema }), controller.review);

export default router;
