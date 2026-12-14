import type { Database } from '../db/client.js';

export const auditRepository = (db: Database) => ({
  record: (username: string, action: string, target?: string, detail?: object) =>
    db
      .insertInto('admin.auditLog')
      .values({ username, action, target, detail: detail ? JSON.stringify(detail) : null })
      .execute(),

  async list(page: number, pageSize: number) {
    const items = await db
      .selectFrom('admin.auditLog')
      .selectAll()
      .orderBy('auditId', 'desc')
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .execute();
    const { total } = await db
      .selectFrom('admin.auditLog')
      .select((eb) => eb.fn.countAll<number>().as('total'))
      .executeTakeFirstOrThrow();
    return { items, total };
  },
});

export type AuditRepository = ReturnType<typeof auditRepository>;
