import { Router } from 'express';
import * as controller from '../controllers/observationController.js';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { idParam } from '../validators/common.js';
import { createObservationSchema, listObservationsQuery, observationImageParams } from '../validators/observations.js';

const router = Router();

router.get('/', optionalAuthenticate, validate({ query: listObservationsQuery }), controller.list);
router.post('/', authenticate, uploadLimiter, validate({ body: createObservationSchema }), controller.create);
router.get('/:id', optionalAuthenticate, validate({ params: idParam }), controller.get);
router.get('/:id/images/:imageId/url', authenticate, validate({ params: observationImageParams }), controller.imageUrl);

export default router;
