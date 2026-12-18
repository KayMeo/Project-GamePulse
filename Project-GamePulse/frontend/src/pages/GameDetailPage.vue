<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, RouterLink } from "vue-router";


import {
  ArrowLeft,
  ExternalLink,
  Gamepad2,
  Plus,
  Check,
  Monitor,
  Laptop,
  Terminal,
} from "lucide-vue-next";

import MetricCard from "../components/common/MetricCard.vue";
import EmptyState from "../components/common/EmptyState.vue";
import HistoryChart from "../components/charts/HistoryChart.vue";

import { useHistoryCharts } from "../composables/useHistoryCharts";
import { useGameDetail } from "../composables/useGameDetail";
import { useCompareStore } from "../stores/compare.store";

import {
  formatNumber,
  formatPrice,
  formatDate,
} from "../utils/formatters";

const route = useRoute();
const compare = useCompareStore();

const {
  game,
  prices,
  players,
  reviews,
  loading,
  historyLoading,
  error,
  historyErrors,
  loadGame,
} = useGameDetail(() => String(route.params.id));

const {
  playerSeries,
  reviewSeries,
  priceCharts,
} = useHistoryCharts(prices, players, reviews);

const imageFailed = ref(false);

watch(
  () => game.value?.header_image_url,
  () => {
    imageFailed.value = false;
  }
);

const selected = computed(() =>
  game.value
    ? compare.isSelected(game.value.game_id)
    : false
);

const platforms = computed(() => {
  if (!game.value) return [];

  return [
    {
      name: "Windows",
      icon: Monitor,
      supported: game.value.supports_windows,
    },
    {
      name: "macOS",
      icon: Laptop,
      supported: game.value.supports_mac,
    },
    {
      name: "Linux",
      icon: Terminal,
      supported: game.value.supports_linux,
    },
  ].filter((platform) => platform.supported === true);
});

const metrics = computed(() => {
  const data = game.value;

  if (!data) return [];

  return [
    {
      label: "Current price",
      value: formatPrice(
        data.current_price,
        data.currency,
        data.is_free
      ),
      description:
        data.discount_pct && data.discount_pct > 0
          ? `${data.discount_pct}% discount`
          : "Current listed price",
    },
    {
      label: "Current players",
      value: formatNumber(data.current_players),
      description: "Latest player count",
    },
    {
      label: "Total reviews",
      value: formatNumber(data.review_total),
      description:
        data.review_score_desc ?? "Steam reviews",
    },
    {
      label: "Historical low",
      value: formatPrice(
        data.historical_low,
        data.currency
      ),
      description: "Lowest recorded price",
    },
    {
      label: "24h peak players",
      value: formatNumber(data.peak_players_24h),
      description: "Peak in the last 24 hours",
    },
    {
      label: "7-day average",
      value: formatNumber(data.avg_players_7d),
      description: "Average concurrent players",
    },
  ];
});

function toggleCompare() {
  if (game.value) {
    compare.toggle(game.value);
  }
}
</script>

<template>
  <section class="game-detail">
    <RouterLink to="/discovery" class="back-link">
      <ArrowLeft :size="17" />
      Back to Discovery
    </RouterLink>

    <div v-if="loading" class="loading-panel">
      <div class="loading-spinner"></div>
      <p>Loading game details...</p>
    </div>

    <EmptyState
      v-else-if="error"
      variant="error"
      title="Unable to load game"
      :description="error"
      action-label="Try again"
      @action="loadGame"
    />

    <template v-else-if="game">
      <div class="game-header">
        <div class="game-cover">
          <img
            v-if="game.header_image_url && !imageFailed"
            :src="game.header_image_url"
            :alt="game.name"
            @error="imageFailed = true"
          />

          <div v-else class="cover-placeholder">
            <Gamepad2 :size="56" :stroke-width="1.2" />
          </div>
        </div>

        <div class="game-identity">
          <div class="eyebrow">
            GAME OVERVIEW
          </div>

          <h1>{{ game.name }}</h1>

          <div class="genres">
            <span
              v-for="genre in game.genres_steam"
              :key="genre"
              class="genre"
            >
              {{ genre }}
            </span>
          </div>

          <p class="release-date">
            Released {{ formatDate(game.release_date) }}
          </p>

          <div class="header-actions">
            <a
              :href="`https://store.steampowered.com/app/${game.steam_appid}/`"
              target="_blank"
              rel="noopener noreferrer"
              class="action-button"
            >
              View on Steam
              <ExternalLink :size="15" />
            </a>

            <button
              type="button"
              class="action-button compare-button"
              :class="{ selected }"
              :disabled="compare.isFull && !selected"
              :aria-pressed="selected"
              @click="toggleCompare"
            >
              <Check v-if="selected" :size="17" />
              <Plus v-else :size="17" />

              {{ selected ? "Added to Compare" : "Add to Compare" }}
            </button>

            <RouterLink
              v-if="compare.count > 0"
              :to="{ name: 'compare' }"
              class="action-button"
            >
              View comparison ({{ compare.count }})
            </RouterLink>
          </div>
        </div>
      </div>

      <div class="metric-grid">
        <MetricCard
          v-for="metric in metrics"
          :key="metric.label"
          :label="metric.label"
          :value="metric.value"
          :description="metric.description"
        />
      </div>

      <div class="panel">
        <div class="panel-heading">
          <h2>Player history</h2>
          <span>UTC · Recorded observations</span>
        </div>

        <div
          v-if="historyLoading"
          class="chart-placeholder"
        >
          Loading history...
        </div>

        <div
          v-else-if="historyErrors.players"
          class="chart-placeholder"
        >
          {{ historyErrors.players }}
        </div>

        <div
          v-else-if="!playerSeries.some(s => s.points.length)"
          class="chart-placeholder"
        >
          No player history available.
        </div>

        <HistoryChart
          v-else
          :series="playerSeries"
          :height="300"
        />
      </div>

      <div class="chart-grid">
        <div class="panel">
          <div class="panel-heading">
            <h2>Price history</h2>
          </div>

          <div
            v-if="historyLoading"
            class="chart-placeholder"
          >
            Loading history...
          </div>

          <div
            v-else-if="historyErrors.prices"
            class="chart-placeholder"
          >
            {{ historyErrors.prices }}
          </div>

          <div
            v-else-if="!priceCharts.length"
            class="chart-placeholder"
          >
            No price history available.
          </div>

          <template v-else>
            <div
              v-for="chart in priceCharts"
              :key="chart.currency"
              class="price-chart-group"
            >
              <div class="chart-caption">
                {{ chart.currency }}
              </div>

              <HistoryChart
                :series="chart.series"
                :currency="chart.currency"
                :height="260"
              />

              <p class="chart-caption">
                {{ chart.series.map(s => s.label).join(" / ") }}
              </p>
            </div>
          </template>
        </div>

        <div class="panel">
          <div class="panel-heading">
            <h2>Review history</h2>
          </div>

          <div
            v-if="historyLoading"
            class="chart-placeholder"
          >
            Loading history...
          </div>

          <div
            v-else-if="historyErrors.reviews"
            class="chart-placeholder"
          >
            {{ historyErrors.reviews }}
          </div>

          <div
            v-else-if="!reviewSeries.some(s => s.points.length)"
            class="chart-placeholder"
          >
            No review history available.
          </div>

          <HistoryChart
            v-else
            :series="reviewSeries"
            :height="260"
          />
        </div>
      </div>

      <div class="panel">
        <div class="panel-heading">
          <h2>Game information</h2>
        </div>

        <dl class="info-grid">
          <div class="info-item">
            <dt>Developer</dt>
            <dd>
              {{ game.developers.join(", ") || "N/A" }}
            </dd>
          </div>

          <div class="info-item">
            <dt>Publisher</dt>
            <dd>
              {{ game.publishers.join(", ") || "N/A" }}
            </dd>
          </div>

          <div class="info-item">
            <dt>Release date</dt>
            <dd>{{ formatDate(game.release_date) }}</dd>
          </div>

          <div class="info-item">
            <dt>Steam App ID</dt>
            <dd>{{ game.steam_appid }}</dd>
          </div>

          <div class="info-item">
            <dt>Supported platforms</dt>

            <dd v-if="platforms.length" class="platforms">
              <span
                v-for="platform in platforms"
                :key="platform.name"
              >
                <component :is="platform.icon" :size="16" />
                {{ platform.name }}
              </span>
            </dd>

            <dd v-else>
              {{
                [
                  game.supports_windows,
                  game.supports_mac,
                  game.supports_linux,
                ].every((value) => value === false)
                  ? "None listed"
                  : "N/A"
              }}
            </dd>
          </div>

          <div class="info-item">
            <dt>Data last updated</dt>
            <dd>{{ formatDate(game.data_as_of) }}</dd>
          </div>
        </dl>
      </div>
    </template>
  </section>
</template>

<style scoped>
.game-detail {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 8px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  transition: color var(--duration-fast);
}

.back-link:hover {
  color: var(--color-primary-hover);
}

.game-header {
  display: grid;
  grid-template-columns: minmax(220px, 340px) minmax(0, 1fr);
  align-items: center;
  gap: 28px;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.game-cover {
  aspect-ratio: 460 / 215;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-surface-active);
}

.game-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
  opacity: 0.55;
}

.game-identity {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}

.eyebrow {
  color: var(--color-primary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1.5px;
}

.game-identity h1 {
  font-size: var(--font-2xl);
  font-weight: 700;
  letter-spacing: -1px;
  overflow-wrap: anywhere;
}

.genres {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.genre {
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-active);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
}

.release-date {
  color: var(--color-text-muted);
  font-size: var(--font-sm);
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
}

.action-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
  transition:
    background var(--duration-fast),
    color var(--duration-fast);
}

.action-button:hover:not(:disabled) {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.compare-button {
  background: var(--color-primary-soft);
  color: var(--color-primary-hover);
  border-color: transparent;
}

.compare-button.selected {
  border-color: var(--color-primary);
}

.action-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(
    auto-fit,
    minmax(min(200px, 100%), 1fr)
  );
  gap: 16px;
}

.panel {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.panel-heading h2 {
  font-size: var(--font-lg);
  font-weight: 600;
}

.panel-heading span {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.chart-placeholder {
  min-height: 220px;
  display: grid;
  place-items: center;
  padding: 20px;
  text-align: center;
  border: 1px dashed var(--color-border-hover);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  font-size: var(--font-sm);
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  margin: 0;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.info-item dt {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.info-item dd {
  margin: 0;
  font-size: var(--font-sm);
  overflow-wrap: anywhere;
}

.platforms {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.platforms span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.loading-panel {
  min-height: 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--color-text-muted);
}

.loading-spinner {
  width: 28px;
  height: 28px;
  border: 2px solid var(--color-border);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1000px) {
  .game-header {
    grid-template-columns: 1fr;
  }

  .game-cover {
    max-width: 460px;
    width: 100%;
  }
}

@media (max-width: 768px) {
  .chart-grid,
  .info-grid {
    grid-template-columns: 1fr;
  }

  .panel,
  .game-header {
    padding: 16px;
  }

  .game-identity h1 {
    font-size: var(--font-xl);
  }
}

@media (prefers-reduced-motion: reduce) {
  .loading-spinner {
    animation: none;
  }
}

.price-chart-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.price-chart-group + .price-chart-group {
  padding-top: 20px;
  border-top: 1px solid var(--color-border);
}

.chart-caption {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

</style>
