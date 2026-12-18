import type { Database } from '../db/client.js';

export const authRepository = (db: Database) => ({
  findUser: (username: string) =>
    db
      .selectFrom('admin.userAccount')
      .selectAll()
      .where('username', '=', username)
      .executeTakeFirst(),

  createSession: (tokenHash: string, userId: number | string, expiresAt: Date) =>
    db.insertInto('admin.session').values({ tokenHash, userId, expiresAt }).execute(),

  findSessionUser: (tokenHash: string) =>
    db
      .selectFrom('admin.session as s')
      .innerJoin('admin.userAccount as u', 'u.userId', 's.userId')
      .select(['u.username', 'u.role'])
      .where('s.tokenHash', '=', tokenHash)
      .where('s.expiresAt', '>', new Date())
      .where('u.isActive', '=', true)
      .executeTakeFirst(),

  deleteSession: (tokenHash: string) =>
    db.deleteFrom('admin.session').where('tokenHash', '=', tokenHash).execute(),

  deleteExpiredSessions: () =>
    db.deleteFrom('admin.session').where('expiresAt', '<=', new Date()).execute(),
});

export type AuthRepository = ReturnType<typeof authRepository>;
