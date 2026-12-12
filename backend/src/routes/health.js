import { Router } from 'express';
import { sendSuccess, sendError } from '../utils/response.js';
import { checkDatabase } from '../database/pool.js';

const router = Router();

// Liveness: the process is up.
router.get('/health', (req, res) =>
  sendSuccess(res, { status: 'ok', service: 'fauntrail-backend', timestamp: new Date().toISOString() })
);

// Readiness: dependencies are reachable. Never reveals connection details.
router.get('/ready', async (req, res) => {
  try {
    await checkDatabase();
    return sendSuccess(res, { status: 'ready', checks: { database: 'ok' } });
  } catch {
    return sendError(res, 503, 'Service not ready: database unavailable', 'NOT_READY');
  }
});

export default router;
