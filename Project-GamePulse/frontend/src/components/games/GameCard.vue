<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import {
  Gamepad2,
  Users,
  Plus,
  Check,
  ArrowUpRight,
} from "lucide-vue-next";

import type { GameSummary } from "../../types/catalog";
import {
  formatNumber,
  formatPrice,
} from "../../utils/formatters";

const props = withDefaults(
  defineProps<{
    game: GameSummary;
    selected?: boolean;
    compareDisabled?: boolean;
  }>(),
  {
    selected: false,
    compareDisabled: false,
  }
);

const emit = defineEmits<{
  toggleCompare: [game: GameSummary];
}>();

const imageFailed = ref(false);

watch(
  () => props.game.header_image_url,
  () => {
    imageFailed.value = false;
  }
);

const price = computed(() =>
  formatPrice(
    props.game.current_price,
    props.game.currency,
    props.game.is_free
  )
);

const genres = computed(() =>
  props.game.genres_steam?.slice(0, 2) ?? []
);
</script>

<template>
  <article class="game-card">
    <RouterLink
      :to="`/games/${game.game_id}`"
      class="game-cover"
      :aria-label="`View ${game.name}`"
    >
      <img
        v-if="game.header_image_url && !imageFailed"
        :src="game.header_image_url"
        :alt="game.name"
        loading="lazy"
        @error="imageFailed = true"
      />

      <div v-else class="cover-placeholder">
        <Gamepad2 :size="42" :stroke-width="1.3" />
      </div>

      <span
        v-if="game.discount_pct && game.discount_pct > 0"
        class="discount"
      >
        -{{ game.discount_pct }}%
      </span>
    </RouterLink>

    <div class="card-body">
      <RouterLink
        :to="`/games/${game.game_id}`"
        class="game-title"
      >
        {{ game.name }}
      </RouterLink>

      <div class="genres">
        <span
          v-for="genre in genres"
          :key="genre"
          class="genre"
        >
          {{ genre }}
        </span>

        <span v-if="!genres.length" class="unknown">
          Uncategorized
        </span>
      </div>

      <div class="metrics">
        <span
          class="price"
          :class="{ free: game.is_free }"
        >
          {{ price }}
        </span>

        <div class="players" title="Current players">
          <Users :size="15" />
          {{ formatNumber(game.current_players) }}
        </div>
      </div>

      <div class="card-footer">
        <button
          type="button"
          class="compare-button"
          :class="{ selected }"
          :disabled="compareDisabled && !selected"
          :aria-pressed="selected"
          @click="emit('toggleCompare', game)"
        >
          <Check v-if="selected" :size="16" />
          <Plus v-else :size="16" />

          {{ selected ? "Added" : "Compare" }}
        </button>

        <RouterLink
          :to="`/games/${game.game_id}`"
          class="detail-link"
          :aria-label="`View details for ${game.name}`"
        >
          <ArrowUpRight :size="18" />
        </RouterLink>
      </div>
    </div>
  </article>
</template>

<style scoped>
.game-card {
  min-width: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition:
    border-color var(--duration-normal),
    transform var(--duration-normal) var(--ease-out);
}

.game-card:hover {
  transform: translateY(-3px);
  border-color: var(--color-border-hover);
}

.game-cover {
  position: relative;
  display: block;
  aspect-ratio: 460 / 215;
  overflow: hidden;
  background: var(--color-surface-hover);
}

.game-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--duration-slow) var(--ease-out);
}

.game-card:hover .game-cover img {
  transform: scale(1.035);
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
  opacity: 0.55;
}

.discount {
  position: absolute;
  top: 12px;
  right: 12px;
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  background: #163322;
  color: var(--color-success);
  font-size: var(--font-xs);
  font-weight: 600;
}

.card-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.game-title {
  font-size: var(--font-base);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--duration-fast);
}

.game-title:hover {
  color: var(--color-primary-hover);
}

.genres {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 24px;
}

.genre {
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-active);
  color: var(--color-text-secondary);
  font-size: var(--font-xs);
}

.unknown {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.metrics {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;
}

.price {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.price.free {
  color: var(--color-success);
}

.players {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid var(--color-border);
}

.compare-button,
.detail-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 10px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
  transition:
    background var(--duration-fast),
    color var(--duration-fast);
}

.compare-button:hover:not(:disabled),
.detail-link:hover,
.compare-button.selected {
  background: var(--color-primary-soft);
  color: var(--color-primary-hover);
}

.compare-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .game-card,
  .game-cover img {
    transition: none;
  }

  .game-card:hover,
  .game-card:hover .game-cover img {
    transform: none;
  }
}
</style>
