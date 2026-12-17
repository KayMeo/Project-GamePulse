<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { RefreshCw } from "lucide-vue-next";

import HistoryChart from "../components/charts/HistoryChart.vue";
import DistributionChart from "../components/charts/DistributionChart.vue";

import {
  getGenreTrends,
  getPriceDistribution,
  getTopDiscounts,
  getPlatforms,
} from "../api/analytics.api";

import { useAnalytics } from "../composables/useAnalytics";
import { formatNumber } from "../utils/formatters";
import type { Money } from "../types/analytics";

const { data, loading, error, reload } = useAnalytics(
  async (signal) => {
    const [genres, prices, discounts, platforms] =
      await Promise.all([
        getGenreTrends(signal),
        getPriceDistribution(signal),
        getTopDiscounts(signal),
        getPlatforms(signal),
      ]);

    return {
      genres,
      prices,
      discounts,
      platforms,
    };
  }
);

const colors = [
  "#818cf8",
  "#4ade80",
  "#38bdf8",
  "#fbbf24",
  "#f472b6",
  "#a78bfa",
];

const genreSeries = computed(() => {
  const genres = data.value?.genres.data ?? [];

  return [...genres]
    .sort((a, b) => {
      const latestA =
        a.points[a.points.length - 1]?.playerVolume ?? 0;

      const latestB =
        b.points[b.points.length - 1]?.playerVolume ?? 0;

      return latestB - latestA;
    })
    .slice(0, 6)
    .map((genre, index) => ({
      label: genre.genreName,
      color: colors[index % colors.length] ?? "#818cf8",

      points: genre.points.flatMap((point) => {
        if (point.playerVolume === null) return [];

        const timestamp = Date.parse(point.date);

        if (!Number.isFinite(timestamp)) return [];

        return [{
          x: timestamp,
          y: point.playerVolume,
        }];
      }).sort((a, b) => a.x - b.x),
    }))
    .filter((series) => series.points.length > 0);
});

const hasGenreHistory = computed(() =>
  genreSeries.value.some(
    (series) => series.points.length > 1
  )
);

const priceBuckets = computed(
  () => data.value?.prices.data.buckets.price ?? []
);

const discountBuckets = computed(
  () => data.value?.prices.data.buckets.discount ?? []
);

const platformStats = computed(
  () => data.value?.platforms.data.platforms ?? []
);

function formatMoney(value: Money): string {
  if (!value) return "N/A";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: value.currency,
  }).format(value.amount);
}
</script>

<template>
  <div class="dashboard-page">
    <header class="dashboard-header">
      <div>
        <h1>Market analytics</h1>
        <p>
          Explore player trends, pricing patterns
          and platform availability.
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
      Loading market analytics...
    </div>

    <div
      v-else-if="error"
      class="dashboard-panel dashboard-state"
    >
      <strong>Unable to load analytics</strong>
      <span>{{ error }}</span>

      <button
        class="dashboard-button"
        @click="reload"
      >
        Try again
      </button>
    </div>

    <template v-else-if="data">
      <!-- Genre trends -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Genre player trends</h2>
            <p>Player volume across the six leading genres</p>
          </div>
        </div>

        <div
          v-if="genreSeries.length === 0"
          class="dashboard-state"
        >
          No genre data available.
        </div>

        <template v-else>
          <HistoryChart
          v-if="hasGenreHistory"
          :series="genreSeries"
          :height="320"
          :show-legend="true"
          />

          <DistributionChart
          v-else
          :labels="genreSeries.map(s => s.label)"
          :values="genreSeries.map(s => s.points[0]?.y ?? 0)"
          label="Current player volume"
          :height="320"
          />

          <p
            v-if="!hasGenreHistory"
            class="dashboard-muted"
          >
            Only snapshot data is available.
            Historical trends will appear as more data is collected.
          </p>

          <p class="dashboard-muted">
            Games may belong to multiple genres.
            Player volumes are not mutually exclusive.
          </p>
        </template>
      </section>

      <!-- Distribution charts -->

      <div class="dashboard-grid">
        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div>
              <h2>Price distribution</h2>
              <p>Games grouped by current price</p>
            </div>
          </div>

          <DistributionChart
            v-if="priceBuckets.length"
            :labels="priceBuckets.map(b => b.label)"
            :values="priceBuckets.map(b => b.gamesCount)"
            label="Games"
          />

          <div v-else class="dashboard-state">
            No price data available.
          </div>
        </section>

        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div>
              <h2>Discount distribution</h2>
              <p>Games grouped by discount range</p>
            </div>
          </div>

          <DistributionChart
            v-if="discountBuckets.length"
            :labels="discountBuckets.map(b => b.label)"
            :values="discountBuckets.map(b => b.gamesCount)"
            label="Games"
            color="#4ade80"
          />

          <div v-else class="dashboard-state">
            No discount data available.
          </div>
        </section>
      </div>

      <!-- Genre price statistics -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Pricing by genre</h2>
            <p>Price statistics for paid games</p>
          </div>
        </div>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Genre</th>
                <th>Games</th>
                <th>Paid games</th>
                <th>Minimum</th>
                <th>Median</th>
                <th>Maximum</th>
                <th>On sale</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="genre in data.prices.data.genres"
                :key="`${genre.taxonomy}-${genre.genreName}`"
              >
                <td>{{ genre.genreName }}</td>
                <td>{{ formatNumber(genre.gamesCount) }}</td>
                <td>{{ formatNumber(genre.paidGamesCount) }}</td>
                <td>{{ formatMoney(genre.priceMin) }}</td>
                <td>{{ formatMoney(genre.priceMedian) }}</td>
                <td>{{ formatMoney(genre.priceMax) }}</td>
                <td>{{ formatNumber(genre.onSaleCount) }}</td>
              </tr>

              <tr v-if="!data.prices.data.genres.length">
                <td colspan="7">No genre pricing data.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p class="dashboard-muted">
          {{ data.prices.meta.note }}
        </p>
      </section>

      <!-- Top discounts -->

      <section class="dashboard-panel">
        <div class="dashboard-panel-header">
          <div>
            <h2>Top discounts</h2>
            <p>Current deals across tracked stores</p>
          </div>
        </div>

        <div
          v-if="!data.discounts.data.length"
          class="dashboard-state"
        >
          No active discounts available.
        </div>

        <div v-else class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Game</th>
                <th>Store</th>
                <th>Price</th>
                <th>Regular price</th>
                <th>Discount</th>
                <th>Historical low</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="deal in data.discounts.data"
                :key="`${deal.gameId}-${deal.storeName}`"
              >
                <td>{{ deal.rank }}</td>

                <td>
                  <RouterLink
                    :to="`/games/${deal.gameId}`"
                    class="dashboard-link"
                  >
                    {{ deal.name }}
                  </RouterLink>
                </td>

                <td>{{ deal.storeName }}</td>
                <td>{{ formatMoney(deal.price) }}</td>
                <td>{{ formatMoney(deal.regularPrice) }}</td>

                <td class="dashboard-positive">
                  -{{ deal.discountPct }}%
                </td>

                <td>
                  {{ formatMoney(deal.historicalLow) }}

                  <span
                    v-if="deal.isAtHistoricalLow"
                    class="dashboard-positive"
                  >
                    · At low
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Platforms -->

      <div class="dashboard-grid">
        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div>
              <h2>Platform availability</h2>
              <p>Number of games supporting each platform</p>
            </div>
          </div>

          <DistributionChart
            v-if="platformStats.length"
            :labels="platformStats.map(p => p.name)"
            :values="platformStats.map(p => p.gamesCount)"
            label="Supported games"
            color="#38bdf8"
          />

          <div v-else class="dashboard-state">
            No platform data available.
          </div>

          <p class="dashboard-muted">
            A game can support multiple platforms.
          </p>
        </section>

        <section class="dashboard-panel">
          <div class="dashboard-panel-header">
            <div>
              <h2>Store price comparison</h2>
              <p>Availability and cheaper offers than Steam</p>
            </div>
          </div>

          <div class="dashboard-table-wrapper">
            <table class="dashboard-table">
              <thead>
                <tr>
                  <th>Store</th>
                  <th>Listed</th>
                  <th>Cheaper</th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="store in data.platforms.data.storePriceGap"
                  :key="store.storeName"
                >
                  <td>{{ store.storeName }}</td>
                  <td>{{ formatNumber(store.gamesListed) }}</td>
                  <td>
                    {{ formatNumber(store.gamesCheaperThanSteam) }}
                  </td>
                </tr>

                <tr v-if="!data.platforms.data.storePriceGap.length">
                  <td colspan="3">No store data available.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <footer class="dashboard-attribution">
        <a
          v-if="data.prices.meta.attribution"
          :href="data.prices.meta.attribution.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ data.prices.meta.attribution.text }}
        </a>

        <div>
          Pricing data as of
          {{ data.prices.meta.dataAsOf ?? "Unknown" }}
        </div>
      </footer>
    </template>
  </div>
</template>
