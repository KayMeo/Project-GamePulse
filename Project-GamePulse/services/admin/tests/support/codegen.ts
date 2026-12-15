// Sinh src/db/types.generated.ts khi không có Postgres thật: npx tsx tests/support/codegen.ts
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { startDatabase } from './database.js';

const database = await startDatabase(54329);
try {
  const { stdout, stderr } = await promisify(exec)('npm run db:types', {
    env: { ...process.env, DATABASE_URL_ADMIN: database.url },
  });
  console.log(stdout, stderr);
} finally {
  await database.stop();
}
