import { AppError } from '../errors.js';
import type { AuditRepository } from '../repositories/audit.repository.js';
import type { PipelineRepository } from '../repositories/pipeline.repository.js';
import type { RunsQuery } from '../schemas/index.js';

export const pipelineService = (repo: PipelineRepository, audit: AuditRepository) => ({
  async runs(query: RunsQuery) {
    const [{ items, total }, open, flows] = await Promise.all([
      repo.listRuns(query),
      repo.openRetryRunIds(),
      repo.flowNames(),
    ]);
    const openIds = new Set(open.map((row) => row.runId));
    return {
      data: items.map((run) => ({ ...run, retryPending: openIds.has(run.runId) })),
      flows: flows.map((row) => row.flowName),
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  },

  retries: () => repo.recentRetries(20),

  /** Chỉ ghi yêu cầu; pipeline (Python) là bên thực thi. */
  async retry(runId: string, username: string) {
    const run = await repo.findRun(runId);
    if (!run) throw new AppError(404, 'RUN_NOT_FOUND', 'Pipeline run not found.');
    if (run.status !== 'failed') {
      throw new AppError(409, 'RUN_NOT_FAILED', 'Only failed runs can be retried.');
    }
    const request = await repo.createRetry(run, username);
    if (!request) throw new AppError(409, 'RETRY_ALREADY_OPEN', 'A retry is already queued.');
    await audit.record(username, 'pipeline_retry', runId, { flowName: run.flowName });
    return request;
  },
});

export type PipelineService = ReturnType<typeof pipelineService>;
