import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/index.js';
import healthRoutes from './routes/health.js';
import apiRoutes from './routes/index.js';
import { requestLogger } from './middleware/requestLogger.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(helmet());
  // Strict CORS: only the configured frontend origin(s); credentials allowed so the refresh cookie is sent.
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(requestLogger);
  app.use(express.json({ limit: config.bodyLimit }));
  app.use(cookieParser());

  app.use(healthRoutes);
  app.use(config.apiBasePath, generalLimiter, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
