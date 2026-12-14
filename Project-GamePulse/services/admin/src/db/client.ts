import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { DB } from './types.generated.js';

// count(*) trả về bigint; quy mô dự án nằm trong giới hạn số an toàn của JS.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
// Giữ nguyên chuỗi YYYY-MM-DD, tránh lệch ngày do múi giờ.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export type Database = Kysely<DB>;

export function createDatabase(connectionString: string, max: number): Database {
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString, max }) }),
    plugins: [new CamelCasePlugin()],
  });
}
