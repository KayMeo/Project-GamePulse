import { sql } from 'kysely';
import type { Database } from '../db/client.js';
import type { Role } from '../schemas/index.js';

/** Chỉ CLI dùng, với kết nối có quyền owner (admin_svc không được tạo user). */
export const provisionRepository = (db: Database) => ({
  upsertUser: (username: string, passwordHash: string, role: Role) =>
    db
      .insertInto('admin.userAccount')
      .values({ username, passwordHash, role })
      .onConflict((oc) => oc.column('username').doUpdateSet({ passwordHash, role, isActive: true }))
      .execute(),

  async disableUser(username: string) {
    const user = await db
      .updateTable('admin.userAccount')
      .set({ isActive: false })
      .where('username', '=', username)
      .returning('userId')
      .executeTakeFirst();
    if (user) await db.deleteFrom('admin.session').where('userId', '=', user.userId).execute();
    return Boolean(user);
  },

  /** Đổi mật khẩu/role thì các phiên cũ phải hết hiệu lực. */
  async revokeSessions(username: string) {
    await db
      .deleteFrom('admin.session')
      .where('userId', 'in', (eb) =>
        eb.selectFrom('admin.userAccount').select('userId').where('username', '=', username),
      )
      .execute();
  },

  async importTrackedFromCore(by: string): Promise<number> {
    const result = await sql`
      INSERT INTO admin.tracked_game
        (steam_appid, name, tracking_group, tracked_since, is_active, updated_by)
      SELECT steam_appid, name, tracking_group, tracked_since, is_active, ${by} FROM core.dim_game
      ON CONFLICT (steam_appid) DO NOTHING
    `.execute(db);
    return Number(result.numAffectedRows ?? 0);
  },
});
