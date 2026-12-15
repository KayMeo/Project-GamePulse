import { z } from 'zod';

const schema = z.object({
  DATABASE_URL_ADMIN: z.string().min(1),
  ADMIN_PORT: z.coerce.number().default(3003),
  LOG_LEVEL: z.string().default('info'),
  NODE_ENV: z.string().default('development'),
  DB_POOL_MAX: z.coerce.number().int().positive().default(5),
  CATALOG_HEALTH_URL: z.url().default('http://localhost:3001/health'),
  ANALYTICS_HEALTH_URL: z.url().default('http://localhost:3002/health'),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(8),
});

export type Env = z.infer<typeof schema>;

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): Env => schema.parse(source);
