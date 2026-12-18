import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { env } from "../config/env.js";

// PostgreSQL DATE represents a calendar date, not a timestamp.
// Preserve YYYY-MM-DD without timezone conversion.
pg.types.setTypeParser(1082, (value: string) => value);

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL_CATALOG,
  max: 10,
});

export const db = new Kysely<Record<string, never>>({
  dialect: new PostgresDialect({ pool }),
});