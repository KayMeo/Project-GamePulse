<script setup lang="ts">
import { computed } from "vue";

import GameCard from "../components/games/GameCard.vue";
import GameCardSkeleton from "../components/games/GameCardSkeleton.vue";
import DiscoveryFilters from "../components/games/DiscoveryFilters.vue";
import EmptyState from "../components/common/EmptyState.vue";
import AppPagination from "../components/common/AppPagination.vue";
import CompareTray from "../components/games/CompareTray.vue";

import { useDiscovery } from "../composables/useDiscovery";
import { useCompareStore } from "../stores/compare.store";
import { formatNumber } from "../utils/formatters";

const {
  games,
  loading,
  error,
  search,
  genre,
  price,
  sort,
  page,
  limit,
  total,
  totalPages,
  loadGames,
  goToPage,
} = useDiscovery();

const firstResult = computed(() =>
  total.value === 0
    ? 0
    : (page.value - 1) * limit.value + 1
);

const lastResult = computed(() =>
  Math.min(page.value * limit.value, total.value)
);

function resetFilters() {
  search.value = "";
  genre.value = "";
  price.value = "";
  sort.value = "players";
}

function changePage(nextPage: number) {
  goToPage(nextPage);

  window.scrollTo({
    top: 0,
    behavior: window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
      ? "instant"
      : "smooth",
  });
}

const compare = useCompareStore();
</script>

<template>
  <section class="discovery":class="{ 'has-compare': compare.count > 0 }">
    <div class="page-heading">
      <h1>Discovery</h1>

      <p>
        Explore games. Discover trends. Find your next favorite.
      </p>
    </div>

    <DiscoveryFilters
      v-model:search="search"
      v-model:genre="genre"
      v-model:price="price"
      v-model:sort="sort"
    />

    <div class="results-header" aria-live="polite">
      <span v-if="loading">Loading games...</span>

      <span v-else-if="error">
        Unable to load games
      </span>

      <span v-else>
        <strong>{{ formatNumber(total) }}</strong>
        {{ total === 1 ? "game" : "games" }} found
      </span>

      <span v-if="!loading && !error && total > 0">
        Showing {{ formatNumber(firstResult) }}–{{
          formatNumber(lastResult)
        }}
      </span>
    </div>

    <div :aria-busy="loading">
      <Transition name="results" mode="out-in">
        <div
          v-if="loading"
          key="loading"
          class="game-grid"
        >
          <GameCardSkeleton
            v-for="item in Math.min(limit, 8)"
            :key="item"
          />
        </div>

        <EmptyState
          v-else-if="error"
          key="error"
          variant="error"
          title="Something went wrong"
          :description="error"
          action-label="Try again"
          @action="loadGames"
        />

        <EmptyState
          v-else-if="games.length === 0"
          key="empty"
          title="No games found"
          description="Try a different search or adjust your filters."
          action-label="Reset filters"
          @action="resetFilters"
        />

        <div v-else key="results" class="results">
          <div class="game-grid">
            <GameCard
              v-for="game in games"
              :key="game.game_id"
              :game="game"
              :selected="compare.isSelected(game.game_id)"
              :compare-disabled="compare.isFull"
              @toggle-compare="compare.toggle"
            />
          </div>

          <AppPagination
            :page="page"
            :total-pages="totalPages"
            @change="changePage"
          />
        </div>
      </Transition>
    </div>
    <CompareTray />
  </section>
</template>

<style scoped>
.discovery {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-heading {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-heading h1 {
  font-size: var(--font-2xl);
  font-weight: 650;
  letter-spacing: -1px;
}

.page-heading p {
  color: var(--color-text-secondary);
  line-height: 1.6;
}

.results-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 20px;
  color: var(--color-text-muted);
  font-size: var(--font-sm);
}

.results-header strong {
  color: var(--color-text);
  font-weight: 600;
}

.results {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.discovery.has-compare {
  padding-bottom: 240px;
}

.game-grid {
  display: grid;
  grid-template-columns: repeat(
    auto-fill,
    minmax(min(240px, 100%), 1fr)
  );
  gap: 20px;
}

.results-enter-active,
.results-leave-active {
  transition: opacity 120ms ease;
}

.results-enter-from,
.results-leave-to {
  opacity: 0;
}

@media (max-width: 600px) {
  .discovery {
    gap: 18px;
  }

  .page-heading h1 {
    font-size: var(--font-xl);
  }

  .game-grid {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .results-enter-active,
  .results-leave-active {
    transition: none;
  }
}
</style>
