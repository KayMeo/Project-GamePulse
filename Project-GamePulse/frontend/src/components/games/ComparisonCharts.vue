<script setup lang="ts">
import { toRef } from "vue";

import HistoryChart from "../charts/HistoryChart.vue";

import { useCompareHistory } from "../../composables/useCompareHistory";

import type { GameDetail } from "../../types/catalog";

const props = defineProps<{
  games: GameDetail[];
}>();

const {
  loading,
  errors,
  playerSeries,
  reviewSeries,
  priceCharts,
  retryHistory,
} = useCompareHistory(toRef(props, "games"));
</script>

<template>
  <section
    v-if="games.length >= 2"
    class="comparison-charts"
  >
    <div class="section-heading">
      <h2>Historical comparison</h2>

      <p>
        Compare recorded trends across selected games.
      </p>
    </div>

    <div v-if="loading" class="chart-panel chart-state">
      Loading historical data...
    </div>

    <template v-else>
      <div
        v-if="errors.length"
        class="history-warning"
        role="alert"
      >
        <p v-for="error in errors" :key="error">
          {{ error }}
        </p>

        <button
          type="button"
          @click="retryHistory"
        >
          Retry history
        </button>
      </div>

      <div class="chart-panel">
        <div class="panel-heading">
          <h3>Player comparison</h3>
          <span>Concurrent players · UTC</span>
        </div>

        <HistoryChart
          v-if="playerSeries.length"
          :series="playerSeries"
          :height="320"
          show-legend
        />

        <div v-else class="chart-state">
          No player history available.
        </div>

        <p
          v-if="
            playerSeries.length > 0 &&
            playerSeries.length < games.length
          "
          class="chart-note"
        >
          Some selected games have no player history.
        </p>
      </div>

      <div class="chart-panel">
        <div class="panel-heading">
          <h3>Price comparison</h3>
          <span>Recorded prices · UTC</span>
        </div>

        <div
          v-if="!priceCharts.length"
          class="chart-state"
        >
          No price history available.
        </div>

        <div
          v-for="chart in priceCharts"
          :key="chart.label"
          class="price-group"
        >
          <p class="chart-note">
            {{ chart.label }}
          </p>

          <HistoryChart
            :series="chart.series"
            :currency="chart.currency"
            :height="280"
            show-legend
          />

          <p
            v-if="chart.series.length < games.length"
            class="chart-note"
          >
            Some games have no price records for this market.
          </p>
        </div>
      </div>

      <div class="chart-panel">
        <div class="panel-heading">
          <h3>Review comparison</h3>
          <span>Positive review ratio · UTC</span>
        </div>

        <HistoryChart
          v-if="reviewSeries.length"
          :series="reviewSeries"
          :height="280"
          percentage
          show-legend
        />

        <div v-else class="chart-state">
          No review history available.
        </div>

        <p
          v-if="
            reviewSeries.length > 0 &&
            reviewSeries.length < games.length
          "
          class="chart-note"
        >
          Some selected games have no review history.
        </p>
      </div>
    </template>
  </section>
</template>

<style scoped>
.comparison-charts {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.section-heading {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-heading h2 {
  font-size: var(--font-xl);
  font-weight: 600;
}

.section-heading p {
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.chart-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.panel-heading h3 {
  font-size: var(--font-lg);
  font-weight: 600;
}

.panel-heading span,
.chart-note {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.chart-state {
  min-height: 200px;
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
  text-align: center;
  font-size: var(--font-sm);
}

.price-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.price-group + .price-group {
  padding-top: 20px;
  border-top: 1px solid var(--color-border);
}

.history-warning {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-warning);
  font-size: var(--font-sm);
}

.history-warning button {
  align-self: flex-start;
  padding: 8px 12px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  cursor: pointer;
}

@media (max-width: 768px) {
  .chart-panel {
    padding: 16px;
  }
}
</style>
