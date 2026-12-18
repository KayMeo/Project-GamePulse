// Postgres trong bộ nhớ (PGlite) cho test, demo và codegen, không cần Docker.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const SQL_DIR = new URL('../../../../infra/db/', import.meta.url);

/** Chạy đúng các file infra/db/*.sql như docker-compose, rồi mở cổng Postgres. */
export async function startDatabase(port: number) {
  const pglite = await PGlite.create({ extensions: { pg_trgm } });
  const files = (await readdir(SQL_DIR)).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) await pglite.exec(await readFile(new URL(file, SQL_DIR), 'utf8'));

  // PGlite là 1 phiên duy nhất; socket server xếp hàng query của nhiều kết nối.
  const server = new PGLiteSocketServer({
    db: pglite,
    port,
    host: '127.0.0.1',
    maxConnections: 10,
  });
  await server.start();
  return {
    pglite,
    url: `postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`,
    async stop() {
      await server.stop();
      await pglite.close();
    },
  };
}
