import express from 'express';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env.js';
import { adminController, authController } from './controllers/index.js';
import type { Database } from './db/client.js';
import { AppError } from './errors.js';
import { errorHandler, requestId, requireCsrfHeader } from './middleware/index.js';
import { auditRepository } from './repositories/audit.repository.js';
import { authRepository } from './repositories/auth.repository.js';
import { dataRepository } from './repositories/data.repository.js';
import { pipelineRepository } from './repositories/pipeline.repository.js';
import { trackedRepository } from './repositories/tracked.repository.js';
import { routes } from './routes/index.js';
import { authService } from './services/auth.service.js';
import { pipelineService } from './services/pipeline.service.js';
import { statusService } from './services/status.service.js';
import { trackedService } from './services/tracked.service.js';

export function createApp(env: Env, db: Database, logger: Logger) {
  const audit = auditRepository(db);
  const auth = authService(authRepository(db), audit, env.SESSION_TTL_HOURS);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // 1 lớp proxy (Caddy) để req.ip là IP client
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      // Không ghi header: cookie phiên không được vào log.
      serializers: {
        req: (req) => ({ method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      customProps: (_req, res) => ({
        request_id: (res as express.Response).locals.requestId,
      }),
    }),
  );
  app.use(requireCsrfHeader);
  app.use(express.json({ limit: '10kb' }));
  app.use(
    routes(
      auth,
      authController(auth, env.NODE_ENV === 'production'),
      adminController({
        status: statusService(dataRepository(db), env.CATALOG_HEALTH_URL, env.ANALYTICS_HEALTH_URL),
        pipeline: pipelineService(pipelineRepository(db), audit),
        tracked: trackedService(trackedRepository(db), audit),
        audit,
      }),
    ),
  );
  app.use(() => {
    throw new AppError(404, 'NOT_FOUND', 'Route not found.');
  });
  app.use(errorHandler(logger));
  return app;
}
