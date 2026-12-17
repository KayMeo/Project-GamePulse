import { CamelCasePlugin, Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { env } from "../config/env.js";
import type { DB } from "./types.generated.js";

// Kiá»ƒu tráº£ vá» tá»« pg: numeric/int8 â†’ number (giÃ¡ trá»‹ trong marts Ä‘á»§ nhá»), date â†’ "YYYY-MM-DD".
const types = {
  getTypeParser: (oid: number, format?: string) => {
    if (oid === 1700 || oid === 20) return (v: string) => Number(v);
    if (oid === 1082) return (v: string) => v;
    return pg.types.getTypeParser(oid, format as "text");
  },
};

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL_ANALYTICS,
  max: env.DB_POOL_MAX,
  types,
});

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool }),
  // underscoreBeforeDigits: growth7d ↔ growth_7d, avgPlayers24h ↔ avg_players_24h.
  // Ngoại lệ price_p25/p75: chỉ đọc qua selectAll() (snake → camel vẫn đúng).
  plugins: [new CamelCasePlugin({ underscoreBeforeDigits: true })],
});

