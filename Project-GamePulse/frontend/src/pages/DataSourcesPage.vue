<script setup lang="ts">
import { computed, ref } from "vue";
import { RefreshCw } from "lucide-vue-next";

import MetricCard from "../components/common/MetricCard.vue";
import { getSourcesStatus } from "../api/analytics.api";
import { useAnalytics } from "../composables/useAnalytics";
import { formatNumber } from "../utils/formatters";

const { data, loading, error, reload } =
  useAnalytics(getSourcesStatus);

const sources = computed(
  () => data.value?.data.sources ?? []
);

const metrics = computed(
  () => data.value?.data.metrics ?? []
);

const recentRuns = computed(
  () => data.value?.data.recentRuns ?? []
);

const search = ref("");

const filteredMetrics = computed(() => {
  const query = search.value.trim().toLowerCase();

  if (!query) return metrics.value;

  return metrics.value.filter((metric) =>
    [
      metric.metricCode,
      metric.name,
      metric.label,
      metric.source,
      metric.formula,
    ].some((value) =>
      value?.toLowerCase().includes(query)
    )
  );
});

const kpis = computed(() => [
  {
    label: "Data sources",
    value: formatNumber(sources.value.length),
    description: "Configured sources",
  },
  {
    label: "Healthy",
    value: formatNumber(
      sources.value.filter(s => s.status === "ok").length
    ),
    tone: "success" as const,
    description: "Within freshness threshold",
  },
  {
    label: "Stale",
    value: formatNumber(
      sources.value.filter(s => s.status === "stale").length
    ),
    description: "Outdated or not yet collected",
  },
  {
    label: "Failing",
    value: formatNumber(
      sources.value.filter(s => s.status === "failing").length
    ),
    tone: "danger" as const,
    description: "Latest collection failed",
  },
]);

const sourceNames: Record<string, string> = {
  steam_players: "Steam Players",
  steam_store: "Steam Store",
  steam_reviews: "Steam Reviews",
  itad: "IsThereAnyDeal",
  igdb: "IGDB",
  steamspy: "SteamSpy",
};

function sourceName(value: string | null): string {
  if (!value) return "—";
  return sourceNames[value] ?? value;
}

function formatTimestamp(value: string | null): string {
  if (!value) return "—";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date) + " UTC";
}

function formatRatio(value: number | null): string {
  return value === null
    ? "N/A"
    : `${(value * 100).toFixed(1)}%`;
}

function formatDuration(
  startedAt: string | null,
  finishedAt: string | null
): string {
  if (!startedAt || !finishedAt) return "—";

  const seconds =
    (Date.parse(finishedAt) - Date.parse(startedAt)) / 1000;

  if (!Number.isFinite(seconds) || seconds < 0) return "—";

  if (seconds < 60) return `${seconds.toFixed(1)}s`;

  return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
}
</script>

<template>
  <div class="dashboard-page">
    <header class="dashboard-header">
      <div>
        <h1>Data sources</h1>
        <p>
          Monitor data freshness, quality and collection
          activity across GamePulse.
        </p>
      </div>

      <button
        class="dashboard-button"
        :disabled="loading"
        @click="reload"
      >
        <RefreshCw :size="16" />
        {{ loading ? "Loading..." : "Refresh" }}
      </button>
    </header>

    <div
      v-if="loading && !data"
      class="dashboard-panel dashboard-state"
    >
      Loading data sources...
    </div>

    <div
      v-else-if="error"
      class="dashboard-panel dashboard-state"
    >
      <strong>Unable to load data sources</strong>
      <span>{{ error }}</span>

      <button
        class="dashboard-button"
        @click="reload"
      >
        Try again
      </button>
    </div>

    <template v-else-if="data">
      <section class="dashboard-kpis">
        <MetricCard
          v-for="metric in kpis"
          :key="metric.label"
          v-bind="metric"
        />
      </section>

      <!-- Source health -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Source health</h2>
            <p>Collection status and freshness thresholds</p>
          </div>
        </div>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th>Last successful collection</th>
                <th>Freshness threshold</th>
                <th>Records loaded</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="source in sources"
                :key="source.source"
              >
                <td>
                  <strong>{{ sourceName(source.source) }}</strong>
                </td>

                <td>
                  <span
                    class="source-status"
                    :class="source.status"
                  >
                    <span class="status-dot"></span>
                    {{ source.status }}
                  </span>
                </td>

                <td>
                  {{ formatTimestamp(source.lastSuccessAt) }}
                </td>

                <td>
                  {{ source.freshnessThresholdHours }}h
                </td>

                <td>
                  {{ formatNumber(source.recordsLastRun) }}
                </td>
              </tr>

              <tr v-if="!sources.length">
                <td colspan="5">No source data available.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Data quality -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Data quality</h2>
            <p>Source matching and associated dbt test results</p>
          </div>
        </div>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Match rate</th>
                <th>Tests passed</th>
                <th>Tests failed</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="source in sources"
                :key="source.source"
              >
                <td>{{ sourceName(source.source) }}</td>

                <td>
                  {{ formatRatio(source.matchRate) }}
                </td>

                <td
                  :class="{
                    'dashboard-positive':
                      source.dqTestsPassed !== null &&
                      source.dqTestsPassed > 0,
                  }"
                >
                  {{ formatNumber(source.dqTestsPassed) }}
                </td>

                <td
                  :class="{
                    'dashboard-negative':
                      source.dqTestsFailed !== null &&
                      source.dqTestsFailed > 0,
                  }"
                >
                  {{ formatNumber(source.dqTestsFailed) }}
                </td>
              </tr>

              <tr v-if="!sources.length">
                <td colspan="4">No quality data available.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p class="dashboard-muted">
          Tests are associated with sources by model category.
          General database tests are not included in these counts.
          N/A indicates unavailable or unassigned results.
        </p>
      </section>

      <!-- Pipeline runs -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Recent pipeline runs</h2>
            <p>Latest collection and transformation activity</p>
          </div>
        </div>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Flow</th>
                <th>Status</th>
                <th>Started</th>
                <th>Duration</th>
                <th>Fetched</th>
                <th>Loaded</th>
                <th>Errors</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="run in recentRuns"
                :key="run.runId"
              >
                <td class="flow-name">
                  {{ run.flowName }}
                </td>

                <td>
                  <span
                    class="source-status"
                    :class="run.status"
                  >
                    <span class="status-dot"></span>
                    {{ run.status.replace(/_/g, " ") }}
                  </span>
                </td>

                <td>{{ formatTimestamp(run.startedAt) }}</td>

                <td>
                  {{
                    formatDuration(
                      run.startedAt,
                      run.finishedAt
                    )
                  }}
                </td>

                <td>{{ formatNumber(run.recordsFetched) }}</td>
                <td>{{ formatNumber(run.recordsLoaded) }}</td>

                <td
                  :class="{
                    'dashboard-negative': run.errorCount > 0,
                  }"
                >
                  {{ formatNumber(run.errorCount) }}
                </td>
              </tr>

              <tr v-if="!recentRuns.length">
                <td colspan="7">No pipeline runs available.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Metric catalog -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Metric catalog</h2>
            <p>
              {{ filteredMetrics.length }} of
              {{ metrics.length }} metric definitions
            </p>
          </div>

          <input
            v-model="search"
            class="metric-search"
            type="search"
            placeholder="Search metrics..."
            aria-label="Search metric definitions"
          />
        </div>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Metric</th>
                <th>Type</th>
                <th>Source</th>
                <th>Definition</th>
                <th>Minimum data</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="metric in filteredMetrics"
                :key="metric.metricCode"
              >
                <td class="metric-code">
                  {{ metric.metricCode }}
                </td>

                <td>
                  <strong>{{ metric.name }}</strong>
                </td>

                <td>
                  <span
                    class="metric-type"
                    :class="metric.label"
                  >
                    {{ metric.label }}
                  </span>
                </td>

                <td>{{ sourceName(metric.source) }}</td>

                <td class="metric-formula">
                  {{ metric.formula ?? "—" }}
                </td>

                <td>{{ metric.minData ?? "—" }}</td>
              </tr>

              <tr v-if="!filteredMetrics.length">
                <td colspan="6">No matching metrics.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer class="dashboard-attribution">
        <span v-if="data.meta.attribution">
          <a
            :href="data.meta.attribution.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ data.meta.attribution.text }}
          </a>
          ·
        </span>

        Data as of {{ formatTimestamp(data.meta.dataAsOf) }}
      </footer>
    </template>
  </div>
</template>

<style scoped>
.source-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-hover);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
  text-transform: capitalize;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.source-status.ok,
.source-status.success {
  color: var(--color-success);
  background: rgba(74, 222, 128, 0.08);
}

.source-status.stale,
.source-status.success_with_errors {
  color: var(--color-warning);
  background: rgba(251, 191, 36, 0.08);
}

.source-status.failing,
.source-status.failed {
  color: var(--color-danger);
  background: rgba(248, 113, 113, 0.08);
}

.source-status.running {
  color: var(--color-primary);
  background: var(--color-primary-soft);
}

.flow-name,
.metric-code {
  font-family: ui-monospace, monospace;
  font-size: var(--font-xs);
}

.metric-code {
  color: var(--color-text-muted);
  white-space: nowrap;
}

.metric-search {
  width: 240px;
  max-width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}

.metric-search:focus {
  outline: 1px solid var(--color-primary);
}

.metric-type {
  display: inline-block;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-hover);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
  text-transform: capitalize;
}

.metric-type.derived {
  color: var(--color-primary);
}

.metric-type.estimated {
  color: var(--color-warning);
}

.metric-formula {
  min-width: 220px;
  max-width: 440px;
  color: var(--color-text-secondary);
  line-height: 1.6;
  overflow-wrap: anywhere;
}
</style>
