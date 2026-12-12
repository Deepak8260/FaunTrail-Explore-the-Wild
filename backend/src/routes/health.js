import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/health', (req, res) =>
  sendSuccess(res, { status: 'ok', service: 'fauntrail-backend', timestamp: new Date().toISOString() })
);

// Database connectivity is wired in during the database phase.
router.get('/ready', (req, res) =>
  sendSuccess(res, {
    status: 'ready',
    checks: { database: 'not_configured' },
  })
);

export default router;
