import type { DataRepository } from '../repositories/data.repository.js';

export interface ServiceStatus {
  name: string;
  status: 'up' | 'down';
  latencyMs: number | null;
  detail: string | null;
}

async function probe(name: string, url: string): Promise<ServiceStatus> {
  const started = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    await response.body?.cancel();
    return {
      name,
      status: response.ok ? 'up' : 'down',
      latencyMs: Math.round(performance.now() - started),
      detail: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return { name, status: 'down', latencyMs: null, detail: timedOut ? 'Timeout' : 'Unreachable' };
  }
}

async function probeDatabase(repo: DataRepository): Promise<ServiceStatus> {
  const started = performance.now();
  try {
    await repo.ping();
    const latencyMs = Math.round(performance.now() - started);
    return { name: 'Database', status: 'up', latencyMs, detail: null };
  } catch {
    return { name: 'Database', status: 'down', latencyMs: null, detail: 'Unreachable' };
  }
}

export const statusService = (repo: DataRepository, catalogUrl: string, analyticsUrl: string) => ({
  async services() {
    const results = await Promise.all([
      probe('Catalog API', catalogUrl),
      probe('Analytics API', analyticsUrl),
      probeDatabase(repo),
    ]);
    return { services: results, checkedAt: new Date() };
  },

  async data() {
    const [counts, martsDataAsOf, lastSuccessfulRunAt, sources] = await Promise.all([
      repo.counts(),
      repo.martsDataAsOf(),
      repo.lastSuccessfulRunAt(),
      repo.sources(),
    ]);
    return { counts, martsDataAsOf, lastSuccessfulRunAt, sources };
  },
});

export type StatusService = ReturnType<typeof statusService>;
