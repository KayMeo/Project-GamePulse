import { config } from "dotenv";
import { z } from "zod";
import { fileURLToPath } from "node:url";

config({
  path: fileURLToPath(
    new URL("../../../../.env", import.meta.url)
  ),
});

const schema = z.object({
  DATABASE_URL_CATALOG: z.string().url(),
  CATALOG_PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGIN: z.string().default(""),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
});

export const env = schema.parse(process.env);
