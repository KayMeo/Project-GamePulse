import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, Request, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { ROLES, type Role } from '../schemas/index.js';
import type { AuthService, SessionUser } from '../services/auth.service.js';

export const SESSION_COOKIE = 'gp_admin';

export const requestId: RequestHandler = (_req, res, next) => {
  res.locals.requestId = randomUUID();
  res.setHeader('X-Request-Id', res.locals.requestId);
  res.setHeader('Cache-Control', 'no-store');
  next();
};

/** Chống CSRF: header tuỳ chỉnh buộc trình duyệt phải preflight với request khác origin. */
export const requireCsrfHeader: RequestHandler = (req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-gamepulse-admin') !== '1') {
    throw new AppError(403, 'CSRF_REJECTED', 'Missing request header.');
  }
  next();
};

export function readToken(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return undefined;
}

export const authenticate =
  (auth: AuthService): RequestHandler =>
  async (req, res, next) => {
    const token = readToken(req);
    const user = token ? await auth.authenticate(token) : undefined;
    if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in required.');
    res.locals.user = user;
    next();
  };

/** viewer < operator < admin */
export const requireRole =
  (minimum: Role): RequestHandler =>
  (_req, res, next) => {
    const { role } = res.locals.user as SessionUser;
    if (ROLES.indexOf(role) < ROLES.indexOf(minimum)) {
      throw new AppError(403, 'FORBIDDEN', `This action requires the ${minimum} role.`);
    }
    next();
  };

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', z.prettifyError(result.error));
  return result.data;
}

export const errorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (error, _req, res, _next) => {
    // Lỗi của express.json() mang sẵn status 4xx.
    const status: number = error instanceof AppError ? error.status : (error.status ?? 500);
    if (status >= 500) {
      logger.error({ err: error, request_id: res.locals.requestId }, 'request failed');
    }
    res.status(status).json({
      error: {
        code: error instanceof AppError ? error.code : status >= 500 ? 'INTERNAL' : 'BAD_REQUEST',
        message: status >= 500 ? 'Internal server error.' : error.message,
        requestId: res.locals.requestId,
      },
    });
  };
