import { Router } from 'express';
import type { adminController, authController } from '../controllers/index.js';
import { authenticate, requireRole } from '../middleware/index.js';
import type { AuthService } from '../services/auth.service.js';

export function routes(
  auth: AuthService,
  session: ReturnType<typeof authController>,
  admin: ReturnType<typeof adminController>,
): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  router.post('/auth/login', session.login);
  router.post('/auth/logout', session.logout);

  // Mọi route phía dưới bắt buộc đăng nhập.
  router.use(authenticate(auth));
  router.get('/auth/me', session.me);

  router.get('/status/services', admin.services);
  router.get('/status/data', admin.data);
  router.get('/pipeline/runs', admin.runs);
  router.get('/pipeline/retries', admin.retries);
  router.post('/pipeline/runs/:runId/retry', requireRole('operator'), admin.retry);
  router.get('/tracked-games', admin.listTracked);
  router.post('/tracked-games', requireRole('admin'), admin.createTracked);
  router.patch('/tracked-games/:appid', requireRole('admin'), admin.updateTracked);
  router.get('/audit', requireRole('admin'), admin.audit);

  return router;
}
