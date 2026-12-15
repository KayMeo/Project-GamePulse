<script setup lang="ts">
import { computed, onUnmounted } from 'vue';
import { api, type DataSummary, type ServiceStatus } from '../api';
import LoadState from '../components/LoadState.vue';
import { dateTime, num } from '../format';
import { useLoad } from '../useLoad';

const services = useLoad(async () => {
  const result = await api<{ data: { services: ServiceStatus[]; checkedAt: string } }>(
    '/status/services',
  );
  return result.data;
});
const summary = useLoad(async () => (await api<{ data: DataSummary }>('/status/data')).data);

const timer = setInterval(services.reload, 30_000);
onUnmounted(() => clearInterval(timer));

const TOTALS = [
  ['activeGames', 'Active games'],
  ['totalGames', 'All games'],
  ['playerSnapshots', 'Player snapshots'],
  ['priceRecords', 'Price records'],
  ['reviewSnapshots', 'Review snapshots'],
] as const;
const MISSING = [
  ['missingPlayers', 'No player data in 24h'],
  ['missingPrice', 'Paid games without a price'],
  ['missingReviews', 'No review data'],
  ['missingGenres', 'No genre'],
  ['notInMarts', 'Not in game_summary'],
] as const;

const noGames = computed(() => summary.data.value?.counts.totalGames === 0);
</script>

<template>
  <h1>Overview</h1>

  <h2>Services</h2>
  <LoadState
    :loading="services.loading.value"
    :error="services.error.value"
    :has-data="!!services.data.value"
    @retry="services.reload"
  >
    <div class="grid">
      <article v-for="s in services.data.value!.services" :key="s.name" class="card">
        <h3>{{ s.name }}</h3>
        <span class="badge" :class="s.status">{{ s.status === 'up' ? 'Up' : 'Down' }}</span>
        <small>{{ s.detail ?? `${s.latencyMs} ms` }}</small>
      </article>
    </div>
    <p class="muted">
      Checked {{ dateTime(services.data.value!.checkedAt) }}; refreshes every 30s.
    </p>
  </LoadState>

  <h2>Data</h2>
  <LoadState
    :loading="summary.loading.value"
    :error="summary.error.value"
    :has-data="!!summary.data.value"
    @retry="summary.reload"
  >
    <p>
      Marts data as of <strong>{{ dateTime(summary.data.value!.martsDataAsOf) }}</strong> · last
      successful pipeline run
      <strong>{{ dateTime(summary.data.value!.lastSuccessfulRunAt) }}</strong>
    </p>
    <div class="grid">
      <article v-for="[key, label] in TOTALS" :key="key" class="card stat">
        <small>{{ label }}</small>
        <strong>{{ num(summary.data.value!.counts[key] ?? null) }}</strong>
      </article>
    </div>

    <h2>Missing data (active games)</h2>
    <p v-if="noGames" class="notice">No games have been loaded yet.</p>
    <div v-else class="grid">
      <article
        v-for="[key, label] in MISSING"
        :key="key"
        class="card stat"
        :class="{ warn: (summary.data.value!.counts[key] ?? 0) > 0 }"
      >
        <small>{{ label }}</small>
        <strong>{{ num(summary.data.value!.counts[key] ?? null) }}</strong>
      </article>
    </div>

    <h2>Sources</h2>
    <p v-if="!summary.data.value!.sources.length" class="notice">No source status yet.</p>
    <div v-else class="table">
      <table>
        <thead>
          <tr>
            <th>Source</th>
            <th>Status</th>
            <th>Last success</th>
            <th>Records last run</th>
            <th>Failed DQ tests</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in summary.data.value!.sources" :key="s.source">
            <td>{{ s.source }}</td>
            <td>
              <span class="badge" :class="s.status">{{ s.status }}</span>
            </td>
            <td>{{ dateTime(s.lastSuccessAt) }}</td>
            <td>{{ num(s.recordsLastRun) }}</td>
            <td>{{ num(s.dqTestsFailed) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </LoadState>
</template>
