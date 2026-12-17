import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// .env ở thư mục gốc dự án (local). Trên production biến môi trường do Docker cung cấp.
config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });

const schema = z.object({
  DATABASE_URL_ANALYTICS: z.string().url(),
  ANALYTICS_PORT: z.coerce.number().int().positive().default(3002),
  CORS_ORIGIN: z.string().default(""),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  LOG_LEVEL: z.string().default("info"),
  CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(300),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof schema>;
export const env: Env = schema.parse(process.env);
