import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { createDatabase, type Database } from '../../src/db/client.js';
import { provisionRepository } from '../../src/repositories/provision.repository.js';
import { hashPassword, hashToken } from '../../src/security.js';
import { startDatabase } from '../support/database.js';
import { FAILED_RUN_ID, OK_RUN_ID, seed, TEST_PASSWORD } from '../support/seed.js';

let database: Awaited<ReturnType<typeof startDatabase>>;
let db: Database;
let server: Server;
let catalog: Server;
let base: string;
const cookies: Record<string, string> = {};

interface Options {
  method?: string;
  as?: string;
  body?: unknown;
  csrf?: boolean;
}

async function call(path: string, { method = 'GET', as, body, csrf = true }: Options = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(as ? { cookie: cookies[as]! } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(csrf ? { 'x-gamepulse-admin': '1' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null, response };
}

const listen = (instance: Server) =>
  new Promise<number>((resolve) => {
    instance.on('listening', () => resolve((instance.address() as AddressInfo).port));
  });

beforeAll(async () => {
  database = await startDatabase(54331);
  await seed(database.pglite);
  // Service chạy đúng quyền admin_svc, nên test cũng kiểm tra luôn GRANT.
  await database.pglite.exec('SET ROLE admin_svc');

  const { createServer } = await import('node:http');
  catalog = createServer((_req, res) => res.end('ok')).listen(0, '127.0.0.1');
  const catalogPort = await listen(catalog);

  const env = loadEnv({
    DATABASE_URL_ADMIN: database.url,
    CATALOG_HEALTH_URL: `http://127.0.0.1:${catalogPort}/health`,
    ANALYTICS_HEALTH_URL: 'http://127.0.0.1:1/health',
  });
  db = createDatabase(database.url, 1);
  server = createApp(env, db, pino({ level: 'silent' })).listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${await listen(server)}`;

  for (const username of ['viewer', 'operator', 'admin']) {
    const { response } = await call('/auth/login', {
      method: 'POST',
      body: { username, password: TEST_PASSWORD },
    });
    cookies[username] = response.headers.get('set-cookie')!.split(';')[0]!;
  }
});

afterAll(async () => {
  server?.close();
  catalog?.close();
  await db?.destroy();
  await database?.stop();
});

describe('authentication', () => {
  it('requires a session on every data route', async () => {
    for (const path of ['/status/data', '/pipeline/runs', '/tracked-games', '/audit']) {
      expect((await call(path)).status).toBe(401);
    }
    expect((await call('/health')).status).toBe(200);
  });

  it('sets an HttpOnly, SameSite=Strict cookie', async () => {
    const { response } = await call('/auth/login', {
      method: 'POST',
      body: { username: 'viewer', password: TEST_PASSWORD },
    });
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Strict/);
  });

  it('rejects writes without the CSRF header', async () => {
    const result = await call(`/pipeline/runs/${FAILED_RUN_ID}/retry`, {
      method: 'POST',
      as: 'admin',
      csrf: false,
    });
    expect(result.status).toBe(403);
    expect(result.json.error.code).toBe('CSRF_REJECTED');
  });

  it('locks out after 5 wrong passwords', async () => {
    const attempt = (password: string) =>
      call('/auth/login', { method: 'POST', body: { username: 'ghost', password } });
    for (let i = 0; i < 5; i++) expect((await attempt('wrong')).status).toBe(401);
    expect((await attempt('wrong')).status).toBe(429);
  });

  it('invalidates the session on logout', async () => {
    const login = await call('/auth/login', {
      method: 'POST',
      body: { username: 'viewer', password: TEST_PASSWORD },
    });
    cookies.temp = login.response.headers.get('set-cookie')!.split(';')[0]!;
    expect((await call('/auth/me', { as: 'temp' })).status).toBe(200);
    expect((await call('/auth/logout', { method: 'POST', as: 'temp' })).status).toBe(204);
    expect((await call('/auth/me', { as: 'temp' })).status).toBe(401);
  });
});

describe('session expiration', () => {
  it('rejects an expired session and cleans it up on the next login', async () => {
    const login = () =>
      call('/auth/login', {
        method: 'POST',
        body: { username: 'viewer', password: TEST_PASSWORD },
      });
    const first = await login();
    cookies.expiring = first.response.headers.get('set-cookie')!.split(';')[0]!;
    expect(first.response.headers.get('set-cookie')).toContain('Max-Age=28800');
    expect((await call('/auth/me', { as: 'expiring' })).status).toBe(200);

    const tokenHash = hashToken(cookies.expiring.split('=')[1]!);
    await database.pglite.exec('RESET ROLE');
    await database.pglite.query(
      "UPDATE admin.session SET expires_at = now() - interval '1 second' WHERE token_hash = $1",
      [tokenHash],
    );
    await database.pglite.exec('SET ROLE admin_svc');

    expect((await call('/auth/me', { as: 'expiring' })).status).toBe(401);
    await login();
    const left = await database.pglite.query('SELECT 1 FROM admin.session WHERE token_hash = $1', [
      tokenHash,
    ]);
    expect(left.rows).toHaveLength(0);
  });
});

describe('role matrix', () => {
  const reads = ['/status/services', '/status/data', '/pipeline/runs', '/pipeline/retries'];

  it.each(['viewer', 'operator', 'admin'])('%s can read the shared pages', async (role) => {
    for (const path of [...reads, '/tracked-games', '/auth/me']) {
      expect((await call(path, { as: role })).status, path).toBe(200);
    }
  });

  // 400/404 nghĩa là đã qua bước kiểm tra quyền; không thay đổi dữ liệu.
  it.each([
    ['viewer', 403, 403, 403, 403],
    ['operator', 404, 403, 403, 403],
    ['admin', 404, 400, 400, 200],
  ])('%s: retry, add, edit, audit', async (role, retry, add, edit, audit) => {
    const unknown = '/pipeline/runs/00000000-0000-4000-8000-000000000999/retry';
    const statuses = [
      await call(unknown, { method: 'POST', as: role }),
      await call('/tracked-games', { method: 'POST', as: role, body: { name: '' } }),
      await call('/tracked-games/1001', { method: 'PATCH', as: role, body: { x: 1 } }),
      await call('/audit', { as: role }),
    ].map((result) => result.status);
    expect(statuses).toEqual([retry, add, edit, audit]);
  });
});

describe('status', () => {
  it('reports which services are up', async () => {
    const { json } = await call('/status/services', { as: 'viewer' });
    const states = Object.fromEntries(
      json.data.services.map((s: { name: string; status: string }) => [s.name, s.status]),
    );
    expect(states).toEqual({ 'Catalog API': 'up', 'Analytics API': 'down', Database: 'up' });
  });

  it('counts games, snapshots and missing data', async () => {
    const { json, status } = await call('/status/data', { as: 'viewer' });
    expect(status).toBe(200);
    expect(json.data.counts).toEqual({
      totalGames: 3,
      activeGames: 3,
      playerSnapshots: 2,
      priceRecords: 1,
      reviewSnapshots: 1,
      missingPrice: 1,
      missingReviews: 2,
      missingPlayers: 2,
      missingGenres: 3,
      notInMarts: 2,
    });
    expect(json.data.martsDataAsOf).toBeTruthy();
    expect(json.data.sources).toHaveLength(2);
  });
});

describe('pipeline', () => {
  const retry = (runId: string, as: string) =>
    call(`/pipeline/runs/${runId}/retry`, { method: 'POST', as });

  it('filters run history', async () => {
    const { json } = await call('/pipeline/runs?status=failed', { as: 'viewer' });
    expect(json.meta.total).toBe(1);
    expect(json.data[0].runId).toBe(FAILED_RUN_ID);
    expect(json.flows).toEqual(['daily_pipeline', 'ingest_players_hourly']);
  });

  it('only lets operators retry, only failed runs, only once', async () => {
    expect((await retry(FAILED_RUN_ID, 'viewer')).status).toBe(403);
    expect((await retry(OK_RUN_ID, 'operator')).status).toBe(409);
    expect((await retry('not-a-uuid', 'operator')).status).toBe(400);

    const accepted = await retry(FAILED_RUN_ID, 'operator');
    expect(accepted.status).toBe(202);
    expect(accepted.json.data.status).toBe('pending');

    const again = await retry(FAILED_RUN_ID, 'operator');
    expect(again.json.error.code).toBe('RETRY_ALREADY_OPEN');

    const runs = await call('/pipeline/runs?status=failed', { as: 'viewer' });
    expect(runs.json.data[0].retryPending).toBe(true);
  });
});

describe('tracked games', () => {
  const game = { steamAppid: 2001, name: 'New Sample', trackingGroup: 'new_release' };

  it('only lets admins change the list', async () => {
    const denied = await call('/tracked-games', { method: 'POST', as: 'operator', body: game });
    expect(denied.status).toBe(403);
    expect((await call('/audit', { as: 'operator' })).status).toBe(403);
  });

  it('adds, rejects duplicates, deactivates and audits', async () => {
    const add = () => call('/tracked-games', { method: 'POST', as: 'admin', body: game });
    expect((await add()).status).toBe(201);
    expect((await add()).status).toBe(409);

    const patched = await call('/tracked-games/2001', {
      method: 'PATCH',
      as: 'admin',
      body: { isActive: false },
    });
    expect(patched.json.data.isActive).toBe(false);

    const inactive = await call('/tracked-games?active=false', { as: 'viewer' });
    expect(inactive.json.meta.total).toBe(1);

    const audit = await call('/audit', { as: 'admin' });
    const actions = audit.json.data.map((entry: { action: string }) => entry.action);
    expect(actions).toEqual(expect.arrayContaining(['tracked_game_add', 'tracked_game_update']));
  });

  it('treats % in the search box literally', async () => {
    const { json } = await call('/tracked-games?search=100%25', { as: 'viewer' });
    expect(json.meta.total).toBe(1);
    expect(json.data[0].steamAppid).toBe(1003);
  });

  it('validates input and unknown games', async () => {
    const invalid = await call('/tracked-games', {
      method: 'POST',
      as: 'admin',
      body: { steamAppid: -1, name: '', trackingGroup: 'x' },
    });
    expect(invalid.status).toBe(400);
    const missing = await call('/tracked-games/999999', {
      method: 'PATCH',
      as: 'admin',
      body: { isActive: true },
    });
    expect(missing.status).toBe(404);
  });
});

describe('provisioning (CLI)', () => {
  it('creates and disables users, and imports tracked games from core', async () => {
    await database.pglite.exec('RESET ROLE');
    const repo = provisionRepository(db);
    await repo.upsertUser('temp-user', await hashPassword(TEST_PASSWORD), 'viewer');
    const { response } = await call('/auth/login', {
      method: 'POST',
      body: { username: 'temp-user', password: TEST_PASSWORD },
    });
    cookies.temp = response.headers.get('set-cookie')!.split(';')[0]!;
    expect((await call('/auth/me', { as: 'temp' })).status).toBe(200);

    expect(await repo.disableUser('temp-user')).toBe(true);
    expect((await call('/auth/me', { as: 'temp' })).status).toBe(401);
    // Cả 3 game trong core đã có sẵn trong danh sách.
    expect(await repo.importTrackedFromCore('cli')).toBe(0);
    await database.pglite.exec('SET ROLE admin_svc');
  });
});

// Chạy cuối: đổi role của phiên PGlite dùng chung.
describe('database grants', () => {
  const denied = async (role: string, statement: string) => {
    await database.pglite.exec(`SET ROLE ${role}`);
    await expect(database.pglite.exec(statement)).rejects.toThrow(/permission denied/);
  };

  it('keeps the admin service out of core data, users and audit history', async () => {
    await denied('admin_svc', "UPDATE core.dim_game SET name = 'x'");
    await denied('admin_svc', "UPDATE admin.user_account SET role = 'admin'");
    await denied('admin_svc', 'DELETE FROM admin.audit_log');
    await denied('analytics_ro', 'SELECT * FROM admin.session');
  });

  it('gives the pipeline what it needs to process retry requests', async () => {
    await database.pglite.exec('SET ROLE pipeline');
    const claimed = await database.pglite.query<{ run_id: string }>(
      `UPDATE admin.retry_request SET status = 'running', started_at = now()
       WHERE request_id = (SELECT request_id FROM admin.retry_request WHERE status = 'pending'
         ORDER BY request_id LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING run_id`,
    );
    expect(claimed.rows[0]?.run_id).toBe(FAILED_RUN_ID);
    await database.pglite.query('SELECT steam_appid FROM admin.tracked_game WHERE is_active');
    await denied('pipeline', "UPDATE admin.retry_request SET requested_by = 'x'");
  });
});
