import { Router } from 'express';
import * as controller from '../controllers/authController.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { csrfProtection } from '../middleware/csrf.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimit.js';
import { registerSchema, loginSchema } from '../validators/auth.js';

const router = Router();

router.post('/register', registerLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', loginLimiter, validate({ body: loginSchema }), controller.login);
router.post('/refresh', csrfProtection, controller.refresh);
router.post('/logout', csrfProtection, controller.logout);
router.get('/me', authenticate, controller.me);

export default router;
