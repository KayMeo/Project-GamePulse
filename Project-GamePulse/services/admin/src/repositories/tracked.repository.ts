import type { Database } from '../db/client.js';
import type { TrackedCreate, TrackedQuery, TrackedUpdate } from '../schemas/index.js';

export const trackedRepository = (db: Database) => ({
  async list({ page, pageSize, search, active }: TrackedQuery) {
    let base = db.selectFrom('admin.trackedGame');
    if (active) base = base.where('isActive', '=', active === 'true');
    if (search) {
      // Escape ký tự đại diện để tìm đúng chuỗi người dùng nhập.
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      const appid = /^\d{1,9}$/.test(search) ? Number(search) : null;
      base = base.where((eb) =>
        eb.or([
          eb('name', 'ilike', pattern),
          ...(appid === null ? [] : [eb('steamAppid', '=', appid)]),
        ]),
      );
    }

    const items = await base
      .selectAll()
      .orderBy('name')
      .orderBy('steamAppid')
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .execute();
    const { total } = await base
      .select((eb) => eb.fn.countAll<number>().as('total'))
      .executeTakeFirstOrThrow();
    return { items, total };
  },

  /** Trả về undefined nếu appid đã tồn tại. */
  create: (game: TrackedCreate, by: string) =>
    db
      .insertInto('admin.trackedGame')
      .values({ ...game, updatedBy: by })
      .onConflict((oc) => oc.column('steamAppid').doNothing())
      .returningAll()
      .executeTakeFirst(),

  update: (steamAppid: number, changes: TrackedUpdate, by: string) =>
    db
      .updateTable('admin.trackedGame')
      .set({ ...changes, updatedBy: by, updatedAt: new Date() })
      .where('steamAppid', '=', steamAppid)
      .returningAll()
      .executeTakeFirst(),
});

export type TrackedRepository = ReturnType<typeof trackedRepository>;
