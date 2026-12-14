import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SQL_DIR = new URL('../../../../infra/db/', import.meta.url);
const read = (file: string) => readFile(new URL(file, SQL_DIR), 'utf8');

let db: PGlite;

/** Cấu trúc, quyền và chủ sở hữu của mọi bảng ngoài schema admin. */
async function snapshot() {
  const columns = await db.query(`
    SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema IN ('raw', 'staging', 'core', 'marts', 'ops')
    ORDER BY 1, 2, 3`);
  const grants = await db.query(`
    SELECT grantee, table_schema, table_name, privilege_type
    FROM information_schema.role_table_grants
    WHERE table_schema IN ('raw', 'staging', 'core', 'marts', 'ops') AND grantee <> 'admin_svc'
    ORDER BY 1, 2, 3, 4`);
  const owners = await db.query(`
    SELECT schemaname, tablename, tableowner FROM pg_tables
    WHERE schemaname IN ('raw', 'staging', 'core', 'marts', 'ops') ORDER BY 1, 2`);
  const rows = await db.query('SELECT * FROM core.dim_game ORDER BY game_id');
  return { columns: columns.rows, grants: grants.rows, owners: owners.rows, rows: rows.rows };
}

// Mô phỏng database đang chạy: đã có 01–05 và có dữ liệu, chưa có admin.
beforeAll(async () => {
  db = await PGlite.create({ extensions: { pg_trgm } });
  const files = (await readdir(SQL_DIR)).filter((name) => /^0[1-5]_.*\.sql$/.test(name)).sort();
  for (const file of files) await db.exec(await read(file));
  await db.exec(`
    INSERT INTO core.dim_game (steam_appid, name, slug, tracking_group, tracked_since)
    VALUES (1001, 'Existing Game', 'existing-game', 'top_reviews', current_date)`);
});

afterAll(() => db?.close());

describe('06_admin.sql on an existing database', () => {
  it('leaves existing schemas, grants and data untouched, and can run twice', async () => {
    const before = await snapshot();
    const migration = await read('06_admin.sql');

    await db.exec(migration);
    await db.query(
      "INSERT INTO admin.tracked_game (steam_appid, name, tracking_group, updated_by) VALUES (1, 'x', 'new_release', 't')",
    );
    await db.exec(migration);

    expect(await snapshot()).toEqual(before);
    const kept = await db.query('SELECT steam_appid FROM admin.tracked_game');
    expect(kept.rows).toHaveLength(1);
  });

  it('lets admin_svc read tables the pipeline creates later', async () => {
    await db.exec('SET ROLE pipeline; CREATE TABLE marts.later (id int); RESET ROLE;');
    await db.exec('SET ROLE admin_svc');
    await expect(db.query('SELECT * FROM marts.later')).resolves.toBeDefined();
    await db.exec('RESET ROLE');
  });
});
