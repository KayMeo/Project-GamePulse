<script setup lang="ts">
import { computed, reactive } from "vue";
import { RouterLink } from "vue-router";
import { Gamepad2, ExternalLink, X, } from "lucide-vue-next";

import type { GameDetail } from "../../types/catalog";

import {
  formatNumber,
  formatPrice,
  formatDate,
} from "../../utils/formatters";

const props = defineProps<{
  games: GameDetail[];
}>();

const emit = defineEmits<{
  remove: [gameId: string];
}>();

const failedImages = reactive(new Set<string>());

interface ComparisonRow {
  label: string;
  value: (game: GameDetail) => string;
}

interface ComparisonGroup {
  title: string;
  rows: ComparisonRow[];
}

function formatPercent(
  value: number | string | null,
  ratio = false
): string {
  if (value === null || value === "") return "N/A";

  const number = Number(value);

  if (!Number.isFinite(number)) return "N/A";

  return `${(ratio ? number * 100 : number).toLocaleString(
    "en-US",
    { maximumFractionDigits: 2 }
  )}%`;
}

function formatList(values: string[]): string {
  return values.join(", ") || "N/A";
}

function formatPlatforms(game: GameDetail): string {
  const platforms = [
    game.supports_windows === true ? "Windows" : "",
    game.supports_mac === true ? "macOS" : "",
    game.supports_linux === true ? "Linux" : "",
  ].filter(Boolean);

  if (platforms.length) {
    return platforms.join(", ");
  }

  const allUnsupported = [
    game.supports_windows,
    game.supports_mac,
    game.supports_linux,
  ].every((value) => value === false);

  return allUnsupported ? "None listed" : "N/A";
}

function formatOwners(game: GameDetail): string {
  if (
    game.owners_min === null ||
    game.owners_max === null
  ) {
    return "N/A";
  }

  return `${formatNumber(game.owners_min)} – ${formatNumber(
    game.owners_max
  )}`;
}

const groups: ComparisonGroup[] = [
  {
    title: "Pricing",
    rows: [
      {
        label: "Current price",
        value: (g) =>
          formatPrice(g.current_price, g.currency, g.is_free),
      },
      {
        label: "Regular price",
        value: (g) =>
          formatPrice(g.regular_price, g.currency),
      },
      {
        label: "Discount",
        value: (g) => formatPercent(g.discount_pct),
      },
      {
        label: "Historical low",
        value: (g) =>
          formatPrice(g.historical_low, g.currency),
      },
      {
        label: "Pricing model",
        value: (g) => g.is_free ? "Free to play" : "Paid",
      },
    ],
  },
  {
    title: "Player Activity",
    rows: [
      {
        label: "Current players",
        value: (g) => formatNumber(g.current_players),
      },
      {
        label: "24h average",
        value: (g) => formatNumber(g.avg_players_24h),
      },
      {
        label: "24h peak",
        value: (g) => formatNumber(g.peak_players_24h),
      },
      {
        label: "7-day average",
        value: (g) => formatNumber(g.avg_players_7d),
      },
      {
        label: "Estimated owners",
        value: formatOwners,
      },
    ],
  },
  {
    title: "Reviews",
    rows: [
      {
        label: "Total reviews",
        value: (g) => formatNumber(g.review_total),
      },
      {
        label: "Positive reviews",
        value: (g) => formatNumber(g.review_positive),
      },
      {
        label: "Negative reviews",
        value: (g) => formatNumber(g.review_negative),
      },
      {
        label: "Positive ratio",
        value: (g) =>
          formatPercent(g.review_positive_ratio, true),
      },
      {
        label: "Review summary",
        value: (g) => g.review_score_desc ?? "N/A",
      },
      {
        label: "Critic score",
        value: (g) => formatNumber(g.critic_score),
      },
      {
        label: "Critic score source",
        value: (g) => g.critic_score_source ?? "N/A",
      },
    ],
  },
  {
    title: "Game Information",
    rows: [
      {
        label: "Genres",
        value: (g) => formatList(g.genres_steam),
      },
      {
        label: "Release date",
        value: (g) => formatDate(g.release_date),
      },
      {
        label: "Developers",
        value: (g) => formatList(g.developers),
      },
      {
        label: "Publishers",
        value: (g) => formatList(g.publishers),
      },
      {
        label: "Platforms",
        value: formatPlatforms,
      },
      {
        label: "Consoles",
        value: (g) => formatList(g.consoles),
      },
      {
        label: "Last updated",
        value: (g) => formatDate(g.data_as_of),
      },
    ],
  },
];

const tableMinWidth = computed(
  () => 180 + props.games.length * 210
);
</script>

<template>
  <div
    class="table-wrapper"
    tabindex="0"
    role="region"
    aria-label="Game comparison table"
  >
    <table
      class="comparison-table"
      :style="{ minWidth: `${tableMinWidth}px` }"
    >
      <thead>
        <tr>
          <th scope="col" class="metric-column">
            <span class="overview-label">
              Game overview
            </span>
          </th>

          <th
            v-for="game in games"
            :key="game.game_id"
            scope="col"
            class="game-column"
          >
            <div class="game-heading">
              <RouterLink
                :to="`/games/${game.game_id}`"
                class="game-cover"
              >
                <img
                  v-if="
                    game.header_image_url &&
                    !failedImages.has(game.game_id)
                  "
                  :src="game.header_image_url"
                  :alt="game.name"
                  @error="failedImages.add(game.game_id)"
                />

                <div v-else class="cover-placeholder">
                  <Gamepad2
                    :size="36"
                    :stroke-width="1.3"
                  />
                </div>
              </RouterLink>

              <RouterLink
                :to="`/games/${game.game_id}`"
                class="game-name"
              >
                {{ game.name }}
              </RouterLink>

              <a
                :href="`https://store.steampowered.com/app/${game.steam_appid}/`"
                target="_blank"
                rel="noopener noreferrer"
                class="steam-link"
              >
                View on Steam
                <ExternalLink :size="13" />
              </a>
              <button
                type="button"
                class="remove-button"
                @click="emit('remove', game.game_id)"
              >
                <X :size="14" />
                Remove
              </button>
            </div>
          </th>
        </tr>
      </thead>

      <tbody
        v-for="group in groups"
        :key="group.title"
      >
        <tr class="group-heading">
          <th
            :colspan="games.length + 1"
            scope="rowgroup"
          >
            {{ group.title }}
          </th>
        </tr>

        <tr
          v-for="row in group.rows"
          :key="row.label"
          class="data-row"
        >
          <th scope="row" class="metric-column">
            {{ row.label }}
          </th>

          <td
            v-for="game in games"
            :key="game.game_id"
            :class="{
              unavailable: row.value(game) === 'N/A',
            }"
          >
            {{ row.value(game) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.table-wrapper {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.comparison-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--font-sm);
}

.comparison-table th,
.comparison-table td {
  padding: 16px;
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid var(--color-border);
  overflow-wrap: anywhere;
}

.comparison-table th {
  font-weight: 500;
}

.metric-column {
  position: sticky;
  left: 0;
  z-index: 2;
  width: 180px;
  background: var(--color-surface);
  color: var(--color-text-secondary);
  border-right: 1px solid var(--color-border);
}

.overview-label {
  font-weight: 600;
  color: var(--color-text);
}

.game-column {
  vertical-align: top !important;
}

.game-heading {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.game-cover {
  width: 100%;
  aspect-ratio: 460 / 215;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-surface-active);
}

.game-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--duration-slow);
}

.game-cover:hover img {
  transform: scale(1.04);
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
}

.game-name {
  font-size: var(--font-base);
  font-weight: 600;
  line-height: 1.5;
}

.game-name:hover {
  color: var(--color-primary-hover);
}

.steam-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.remove-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
  cursor: pointer;
  transition: all var(--duration-fast);
}

.remove-button:hover {
  color: var(--color-danger);
  border-color: var(--color-danger);
}

.steam-link:hover {
  color: var(--color-primary-hover);
}

.group-heading th {
  padding: 14px 16px;
  background: var(--color-surface-active);
  color: var(--color-primary-hover);
  font-size: var(--font-sm);
  font-weight: 600;
}

.data-row td {
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}

.data-row:hover td,
.data-row:hover .metric-column {
  background: var(--color-surface-hover);
}

.unavailable {
  color: var(--color-text-muted);
}

tbody:last-child tr:last-child th,
tbody:last-child tr:last-child td {
  border-bottom: none;
}

@media (max-width: 768px) {
  .metric-column {
    width: 130px;
  }

  .comparison-table th,
  .comparison-table td {
    padding: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-cover img {
    transition: none;
  }
}
</style>
