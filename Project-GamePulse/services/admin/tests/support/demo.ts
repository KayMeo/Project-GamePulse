// Chạy admin API trên database giả trong bộ nhớ: npm run demo -w services/admin
// Tắt đi là mất dữ liệu. User: viewer / operator / admin, mật khẩu trong seed.ts.
import { pino } from 'pino';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { createDatabase } from '../../src/db/client.js';
import { startDatabase } from './database.js';
import { seed } from './seed.js';

const database = await startDatabase(54330);
await seed(database.pglite);
// Chạy đúng quyền của service thật.
await database.pglite.exec('SET ROLE admin_svc');

const env = loadEnv({ ...process.env, DATABASE_URL_ADMIN: database.url });
const db = createDatabase(env.DATABASE_URL_ADMIN, 1);
const logger = pino({ level: env.LOG_LEVEL, base: { service: 'admin-demo' } });

createApp(env, db, logger).listen(env.ADMIN_PORT, '127.0.0.1', () => {
  logger.info(`demo admin API on http://127.0.0.1:${env.ADMIN_PORT}`);
});
