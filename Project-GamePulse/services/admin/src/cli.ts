import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { createDatabase } from './db/client.js';
import { provisionRepository } from './repositories/provision.repository.js';
import { ROLES, type Role } from './schemas/index.js';
import { hashPassword } from './security.js';

const USAGE = `Usage:
  create-user <username> <viewer|operator|admin>   (also resets password/role)
  disable-user <username>
  import-tracked                                   (copy core.dim_game into the tracked list)

Requires DATABASE_URL_ADMIN_OWNER (a role that owns schema admin).`;

async function readPassword(): Promise<string> {
  process.stdout.write('Password (min 12 characters, hidden): ');
  const muted = new Writable({ write: (_chunk, _enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  const password = await rl.question('');
  rl.close();
  process.stdout.write('\n');
  return password;
}

async function main() {
  const [command, username, role] = process.argv.slice(2);
  const url = process.env.DATABASE_URL_ADMIN_OWNER;
  if (!url) throw new Error(USAGE);
  const db = createDatabase(url, 1);
  const repo = provisionRepository(db);
  try {
    if (command === 'create-user' && username && ROLES.includes(role as Role)) {
      const password = await readPassword();
      if (password.length < 12) throw new Error('Password must be at least 12 characters.');
      await repo.upsertUser(username, await hashPassword(password), role as Role);
      await repo.revokeSessions(username);
      console.log(`Saved user ${username} (${role}).`);
    } else if (command === 'disable-user' && username) {
      console.log((await repo.disableUser(username)) ? 'Disabled.' : 'No such user.');
    } else if (command === 'import-tracked') {
      console.log(`Imported ${await repo.importTrackedFromCore('cli')} games.`);
    } else {
      throw new Error(USAGE);
    }
  } finally {
    await db.destroy();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
