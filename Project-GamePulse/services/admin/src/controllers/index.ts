import type { CookieOptions, RequestHandler } from 'express';
import { parse, readToken, SESSION_COOKIE } from '../middleware/index.js';
import type { AuditRepository } from '../repositories/audit.repository.js';
import * as s from '../schemas/index.js';
import type { AuthService, SessionUser } from '../services/auth.service.js';
import type { PipelineService } from '../services/pipeline.service.js';
import type { StatusService } from '../services/status.service.js';
import type { TrackedService } from '../services/tracked.service.js';

export function authController(auth: AuthService, secureCookie: boolean) {
  const cookie: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: secureCookie,
    path: '/', // Caddy/Vite gỡ prefix, nên không giới hạn theo path của service
  };

  const login: RequestHandler = async (req, res) => {
    const body = parse(s.loginBody, req.body);
    const session = await auth.login(body.username, body.password, req.ip ?? 'unknown');
    res.cookie(SESSION_COOKIE, session.token, { ...cookie, maxAge: session.maxAgeMs });
    res.json({ data: session.user });
  };

  const logout: RequestHandler = async (req, res) => {
    const token = readToken(req);
    if (token) await auth.logout(token);
    res.clearCookie(SESSION_COOKIE, cookie);
    res.status(204).end();
  };

  const me: RequestHandler = (_req, res) => {
    res.json({ data: res.locals.user });
  };

  return { login, logout, me };
}

const actor = (user: unknown) => (user as SessionUser).username;

export function adminController(deps: {
  status: StatusService;
  pipeline: PipelineService;
  tracked: TrackedService;
  audit: AuditRepository;
}) {
  const { status, pipeline, tracked, audit } = deps;

  return {
    services: (async (_req, res) => {
      res.json({ data: await status.services() });
    }) as RequestHandler,
    data: (async (_req, res) => {
      res.json({ data: await status.data() });
    }) as RequestHandler,
    runs: (async (req, res) => {
      res.json(await pipeline.runs(parse(s.runsQuery, req.query)));
    }) as RequestHandler,
    retries: (async (_req, res) => {
      res.json({ data: await pipeline.retries() });
    }) as RequestHandler,
    retry: (async (req, res) => {
      const { runId } = parse(s.runParams, req.params);
      res.status(202).json({ data: await pipeline.retry(runId, actor(res.locals.user)) });
    }) as RequestHandler,
    listTracked: (async (req, res) => {
      res.json(await tracked.list(parse(s.trackedQuery, req.query)));
    }) as RequestHandler,
    createTracked: (async (req, res) => {
      const body = parse(s.trackedCreate, req.body);
      res.status(201).json({ data: await tracked.create(body, actor(res.locals.user)) });
    }) as RequestHandler,
    updateTracked: (async (req, res) => {
      const { appid } = parse(s.trackedParams, req.params);
      const body = parse(s.trackedUpdate, req.body);
      res.json({ data: await tracked.update(appid, body, actor(res.locals.user)) });
    }) as RequestHandler,
    audit: (async (req, res) => {
      const { page, pageSize } = parse(s.pageQuery, req.query);
      const { items, total } = await audit.list(page, pageSize);
      res.json({ data: items, meta: { page, pageSize, total } });
    }) as RequestHandler,
  };
}
