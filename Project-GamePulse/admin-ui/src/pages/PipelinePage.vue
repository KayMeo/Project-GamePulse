<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, type Meta, type PipelineRun, type RetryRequest } from '../api';
import { useAuth } from '../auth';
import LoadState from '../components/LoadState.vue';
import Pager from '../components/Pager.vue';
import { dateTime, num } from '../format';
import { useLoad } from '../useLoad';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const actionError = ref('');
const busy = ref('');

const query = computed(() => {
  const params = new URLSearchParams();
  for (const key of ['status', 'flow', 'page']) {
    const value = route.query[key];
    if (typeof value === 'string' && value) params.set(key, value);
  }
  return params.toString();
});

const runs = useLoad(
  () => api<{ data: PipelineRun[]; flows: string[]; meta: Meta }>(`/pipeline/runs?${query.value}`),
  [query],
);
const retries = useLoad(
  async () => (await api<{ data: RetryRequest[] }>('/pipeline/retries')).data,
);

// Đổi bộ lọc thì quay về trang 1.
function filter(key: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  router.push({ query: { ...route.query, [key]: value || undefined, page: undefined } });
}

async function retry(run: PipelineRun) {
  if (!window.confirm(`Queue a retry of ${run.flowName} (${dateTime(run.startedAt)})?`)) return;
  busy.value = run.runId;
  actionError.value = '';
  try {
    await api(`/pipeline/runs/${run.runId}/retry`, 'POST');
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'Retry failed.';
  } finally {
    busy.value = '';
    await Promise.all([runs.reload(), retries.reload()]);
  }
}
</script>

<template>
  <h1>Pipeline history</h1>
  <div class="filters">
    <label>
      Status
      <select :value="route.query.status ?? ''" @change="filter('status', $event)">
        <option value="">All</option>
        <option value="success">Success</option>
        <option value="success_with_errors">Success with errors</option>
        <option value="failed">Failed</option>
        <option value="running">Running</option>
      </select>
    </label>
    <label>
      Flow
      <select :value="route.query.flow ?? ''" @change="filter('flow', $event)">
        <option value="">All</option>
        <option v-for="name in runs.data.value?.flows" :key="name" :value="name">{{ name }}</option>
      </select>
    </label>
    <button type="button" @click="(runs.reload(), retries.reload())">Refresh</button>
  </div>
  <p v-if="actionError" class="notice bad" role="alert">{{ actionError }}</p>

  <LoadState
    :loading="runs.loading.value"
    :error="runs.error.value"
    :has-data="!!runs.data.value"
    :empty="runs.data.value?.meta.total === 0"
    empty-text="No pipeline runs match."
    @retry="runs.reload"
  >
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>Flow</th>
            <th>Source</th>
            <th>Started</th>
            <th>Finished</th>
            <th>Status</th>
            <th>Loaded</th>
            <th>Errors</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="run in runs.data.value!.data" :key="run.runId">
            <td>{{ run.flowName }}</td>
            <td>{{ run.source ?? '—' }}</td>
            <td>{{ dateTime(run.startedAt) }}</td>
            <td>{{ dateTime(run.finishedAt) }}</td>
            <td>
              <span class="badge" :class="run.status">{{ run.status.replace(/_/g, ' ') }}</span>
              <template v-if="run.status === 'failed'">
                <span v-if="run.retryPending" class="muted">Retry queued</span>
                <button
                  v-else-if="auth.can('operator')"
                  type="button"
                  :disabled="busy === run.runId"
                  @click="retry(run)"
                >
                  Retry
                </button>
              </template>
            </td>
            <td>{{ num(run.recordsLoaded) }}</td>
            <td class="wrap">
              {{ run.errorCount }}
              <small v-if="run.errorSample">{{ run.errorSample }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <Pager :meta="runs.data.value!.meta" />
  </LoadState>

  <h2>Recent retry requests</h2>
  <p class="muted">Requests stay “pending” until the pipeline worker picks them up.</p>
  <LoadState
    :loading="retries.loading.value"
    :error="retries.error.value"
    :has-data="!!retries.data.value"
    :empty="retries.data.value?.length === 0"
    empty-text="No retries requested yet."
    @retry="retries.reload"
  >
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>Flow</th>
            <th>Requested by</th>
            <th>Requested</th>
            <th>Status</th>
            <th>Message</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in retries.data.value" :key="r.requestId">
            <td>{{ r.flowName }}</td>
            <td>{{ r.requestedBy }}</td>
            <td>{{ dateTime(r.requestedAt) }}</td>
            <td>
              <span class="badge" :class="r.status">{{ r.status }}</span>
            </td>
            <td class="wrap">{{ r.message ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </LoadState>
</template>
