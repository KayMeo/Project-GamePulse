import { pino } from 'pino';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './db/client.js';

const env = loadEnv();
const logger = pino({ level: env.LOG_LEVEL, base: { service: 'admin' } });
const db = createDatabase(env.DATABASE_URL_ADMIN, env.DB_POOL_MAX);

createApp(env, db, logger).listen(env.ADMIN_PORT, () => {
  logger.info(`admin-service listening on :${env.ADMIN_PORT}`);
});
