import { sql } from 'kysely';
import type { Database } from '../db/client.js';
import type { RunsQuery } from '../schemas/index.js';

export const pipelineRepository = (db: Database) => ({
  async listRuns({ page, pageSize, status, flow }: RunsQuery) {
    let base = db.selectFrom('ops.pipelineRun');
    if (status) base = base.where('status', '=', status);
    if (flow) base = base.where('flowName', '=', flow);

    const items = await base
      .selectAll()
      .orderBy('startedAt', 'desc')
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .execute();
    const { total } = await base
      .select((eb) => eb.fn.countAll<number>().as('total'))
      .executeTakeFirstOrThrow();
    return { items, total };
  },

  flowNames: () =>
    db.selectFrom('ops.pipelineRun').select('flowName').distinct().orderBy('flowName').execute(),

  findRun: (runId: string) =>
    db.selectFrom('ops.pipelineRun').selectAll().where('runId', '=', runId).executeTakeFirst(),

  /** Trả về undefined nếu đã có yêu cầu đang mở cho run này (ux_retry_open). */
  createRetry: (run: { runId: string; flowName: string; source: string | null }, by: string) =>
    db
      .insertInto('admin.retryRequest')
      .values({ runId: run.runId, flowName: run.flowName, source: run.source, requestedBy: by })
      .onConflict((oc) =>
        // Điều kiện phải khớp index một phần ux_retry_open.
        oc
          .column('runId')
          .where(sql<boolean>`status in ('pending', 'running')`)
          .doNothing(),
      )
      .returningAll()
      .executeTakeFirst(),

  recentRetries: (limit: number) =>
    db
      .selectFrom('admin.retryRequest')
      .selectAll()
      .orderBy('requestId', 'desc')
      .limit(limit)
      .execute(),

  openRetryRunIds: () =>
    db
      .selectFrom('admin.retryRequest')
      .select('runId')
      .where('status', 'in', ['pending', 'running'])
      .execute(),
});

export type PipelineRepository = ReturnType<typeof pipelineRepository>;
