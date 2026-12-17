<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import {
  RefreshCw,
  TrendingUp,
  Tag,
  ChartNoAxesCombined,
  ShoppingBag,
} from "lucide-vue-next";

import MetricCard from "../components/common/MetricCard.vue";
import { getOverview } from "../api/analytics.api";
import { useAnalytics } from "../composables/useAnalytics";
import { formatNumber } from "../utils/formatters";
import type { Money } from "../types/analytics";

const { data, loading, error, reload } =
  useAnalytics(getOverview);

const overview = computed(() => data.value?.data);

const maxPlayers = computed(() =>
  Math.max(
    1,
    ...(overview.value?.topPlayers ?? []).map(
      (game) => game.currentPlayers ?? 0
    )
  )
);

const kpis = computed(() => {
  const values = overview.value?.kpis;

  if (!values) return [];

  return [
    {
      label: "Tracked games",
      value: formatNumber(values.trackedGames),
      description: "Active game catalog",
    },
    {
      label: "Current players",
      value: formatNumber(values.totalCurrentPlayers),
      description: "Across tracked games",
    },
    {
      label: "Games on sale",
      value:
        values.onSaleRatio === null
          ? "N/A"
          : `${(values.onSaleRatio * 100).toFixed(1)}%`,
      description: "Share of priced games",
    },
    {
      label: "Historical lows",
      value: formatNumber(values.gamesAtHistoricalLow),
      description: "Games at their lowest price",
    },
  ];
});

function formatMoney(value: Money): string {
  if (value === null) return "N/A";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: value.currency,
  }).format(value.amount);
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Unknown";

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value)) + " UTC";
}
</script>

<template>
  <div class="dashboard-page">
    <header class="dashboard-header">
      <div>
        <h1>Market overview</h1>
        <p>
          Track player activity and discover the latest
          market trends.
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
      Loading market overview...
    </div>

    <div
      v-else-if="error"
      class="dashboard-panel dashboard-state"
    >
      <strong>Unable to load market overview</strong>
      <span>{{ error }}</span>

      <button
        class="dashboard-button"
        @click="reload"
      >
        Try again
      </button>
    </div>

    <template v-else-if="overview">
      <section class="dashboard-kpis">
        <MetricCard
          v-for="metric in kpis"
          :key="metric.label"
          v-bind="metric"
        />
      </section>

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Most played games</h2>
            <p>Ranked by current player count</p>
          </div>

          <RouterLink
            to="/discovery"
            class="dashboard-link"
          >
            Explore games
          </RouterLink>
        </div>

        <div
          v-if="overview.topPlayers.length === 0"
          class="dashboard-state"
        >
          No player data available.
        </div>

        <div v-else class="player-ranking">
          <RouterLink
            v-for="(game, index) in overview.topPlayers"
            :key="game.gameId"
            :to="`/games/${game.gameId}`"
            class="player-row"
          >
            <span class="rank">
              {{ String(index + 1).padStart(2, "0") }}
            </span>

            <img
              v-if="game.headerImageUrl"
              :src="game.headerImageUrl"
              :alt="game.name"
              class="game-image"
              loading="lazy"
            />

            <div
              v-else
              class="game-image image-placeholder"
            >
              GP
            </div>

            <div class="player-content">
              <div class="player-heading">
                <strong>{{ game.name }}</strong>

                <span class="player-count">
                  {{ formatNumber(game.currentPlayers) }}
                </span>
              </div>

              <div class="player-track">
                <div
                  class="player-fill"
                  :style="{
                    width: `${
                      ((game.currentPlayers ?? 0) /
                        maxPlayers) * 100
                    }%`,
                  }"
                />
              </div>
            </div>
          </RouterLink>
        </div>
      </section>

      <div class="dashboard-grid">
        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div class="section-title">
              <TrendingUp :size="20" />
              <h2>Rising genres</h2>
            </div>

            <RouterLink
              to="/analytics"
              class="dashboard-link"
            >
              View analytics
            </RouterLink>
          </div>

          <div
            v-if="
              overview.risingGenresInsufficientData ||
              overview.risingGenres.length === 0
            "
            class="dashboard-state"
          >
            <ChartNoAxesCombined :size="32" />
            <span>Not enough historical data yet.</span>
          </div>

          <div v-else class="summary-list">
            <div
              v-for="genre in overview.risingGenres"
              :key="genre.genreId"
              class="summary-row"
            >
              <div>
                <strong>{{ genre.name }}</strong>

                <span class="dashboard-muted">
                  {{ formatNumber(genre.playerVolume) }}
                  player volume
                </span>
              </div>

              <span class="dashboard-muted">
                {{
                  genre.insufficientData
                    ? "Insufficient data"
                    : "7-day trend available"
                }}
              </span>
            </div>
          </div>
        </section>

        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div class="section-title">
              <Tag :size="20" />
              <h2>Best deals</h2>
            </div>

            <RouterLink
              to="/analytics"
              class="dashboard-link"
            >
              View discounts
            </RouterLink>
          </div>

          <div
            v-if="overview.bestDeals.length === 0"
            class="dashboard-state"
          >
            <ShoppingBag :size="32" />
            <span>No active deals available.</span>
          </div>

          <div v-else class="summary-list">
            <RouterLink
              v-for="deal in overview.bestDeals"
              :key="deal.gameId"
              :to="`/games/${deal.gameId}`"
              class="summary-row deal-row"
            >
              <div>
                <strong>{{ deal.name }}</strong>

                <span
                  v-if="deal.isAtHistoricalLow"
                  class="historical-low"
                >
                  Historical low
                </span>
              </div>

              <div class="deal-price">
                <span class="discount">
                  -{{ deal.discountPct }}%
                </span>

                <strong>
                  {{ formatMoney(deal.price) }}
                </strong>

                <del v-if="deal.regularPrice">
                  {{ formatMoney(deal.regularPrice) }}
                </del>
              </div>
            </RouterLink>
          </div>
        </section>
      </div>

      <footer
        v-if="data"
        class="dashboard-attribution"
      >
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

        Data as of
        {{ formatTimestamp(data.meta.dataAsOf) }}
      </footer>
    </template>
  </div>
</template>

<style scoped>
.player-ranking,
.summary-list {
  display: flex;
  flex-direction: column;
}

.player-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 10px;
  border-bottom: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  text-decoration: none;
  transition: background var(--duration-fast);
}

.player-row:last-child {
  border-bottom: 0;
}

.player-row:hover,
.deal-row:hover {
  background: var(--color-surface-hover);
}

.rank {
  min-width: 24px;
  color: var(--color-text-muted);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
}

.game-image {
  width: 112px;
  aspect-ratio: 460 / 215;
  object-fit: cover;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}

.image-placeholder {
  display: grid;
  place-items: center;
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
}

.player-content {
  flex: 1;
  min-width: 0;
}

.player-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  font-size: var(--font-sm);
}

.player-heading strong {
  font-weight: 550;
}

.player-count {
  color: var(--color-text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.player-track {
  height: 6px;
  overflow: hidden;
  background: var(--color-surface-active);
  border-radius: 6px;
}

.player-fill {
  height: 100%;
  background: var(--color-primary);
  border-radius: inherit;
  transition: width var(--duration-slow);
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.section-title svg {
  color: var(--color-primary);
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 8px;
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-sm);
}

.summary-row:last-child {
  border-bottom: 0;
}

.summary-row > div {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.deal-row {
  color: var(--color-text);
  text-decoration: none;
  border-radius: var(--radius-sm);
}

.deal-price {
  align-items: flex-end;
  white-space: nowrap;
}

.deal-price del {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.discount,
.historical-low {
  color: var(--color-success);
  font-size: var(--font-xs);
}

.discount {
  padding: 4px 8px;
  background: rgba(74, 222, 128, 0.1);
  border-radius: var(--radius-sm);
}

@media (max-width: 640px) {
  .game-image {
    width: 64px;
  }

  .player-row {
    gap: 10px;
  }

  .player-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .rank {
    min-width: 16px;
  }
}
</style>
