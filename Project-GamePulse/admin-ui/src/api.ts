export type Role = 'viewer' | 'operator' | 'admin';
export interface User {
  username: string;
  role: Role;
}
export interface Meta {
  page: number;
  pageSize: number;
  total: number;
}
export interface ServiceStatus {
  name: string;
  status: 'up' | 'down';
  latencyMs: number | null;
  detail: string | null;
}
export interface DataSummary {
  counts: Record<string, number>;
  martsDataAsOf: string | null;
  lastSuccessfulRunAt: string | null;
  sources: {
    source: string;
    status: 'ok' | 'stale' | 'failing';
    lastSuccessAt: string | null;
    recordsLastRun: number | null;
    dqTestsFailed: number | null;
  }[];
}
export interface PipelineRun {
  runId: string;
  flowName: string;
  source: string | null;
  startedAt: string;
  finishedAt: string | null;
  status: 'running' | 'success' | 'success_with_errors' | 'failed';
  recordsLoaded: number | null;
  errorCount: number;
  errorSample: string | null;
  retryPending: boolean;
}
export interface RetryRequest {
  requestId: number;
  flowName: string;
  requestedBy: string;
  requestedAt: string;
  status: string;
  message: string | null;
}
export interface TrackedGame {
  steamAppid: number;
  name: string;
  trackingGroup: 'top_reviews' | 'new_release';
  trackedSince: string;
  isActive: boolean;
  updatedBy: string;
}
export interface AuditEntry {
  auditId: number;
  at: string;
  username: string;
  action: string;
  target: string | null;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let onUnauthenticated = () => {};
export const setUnauthenticatedHandler = (handler: () => void) => {
  onUnauthenticated = handler;
};

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/admin${path}`, {
      method,
      headers: {
        'x-gamepulse-admin': '1',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the admin service.');
  }
  if (response.status === 204) return undefined as T;
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') onUnauthenticated();
    throw new ApiError(response.status, json?.error?.message ?? `HTTP ${response.status}`);
  }
  return json as T;
}
