import { Router } from 'express';
import * as controller from '../controllers/uploadController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { presignSchema, completeSchema } from '../validators/uploads.js';

const router = Router();

router.use(authenticate); // uploads always require a signed-in user
router.post('/presign', uploadLimiter, validate({ body: presignSchema }), controller.presign);
router.post('/complete', validate({ body: completeSchema }), controller.complete);

export default router;
