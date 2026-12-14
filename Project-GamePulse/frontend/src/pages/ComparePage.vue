<script setup lang="ts">
import { watch } from "vue";
import { useRoute, useRouter, RouterLink,} 
from "vue-router";import { ArrowLeft } from "lucide-vue-next";

import EmptyState from "../components/common/EmptyState.vue";

import { useCompare } from "../composables/useCompare";
import { useCompareStore } from "../stores/compare.store";

import ComparisonTable from "../components/games/ComparisonTable.vue";
import ComparisonCharts from "../components/games/ComparisonCharts.vue";


const route = useRoute();
const router = useRouter();

const compare = useCompareStore();

const {
  games,
  loading,
  error,
  loadComparison,
  importSharedSelection,
} = useCompare();

watch(
  () => route.query.ids,
  async (rawIds) => {
    if (rawIds === undefined) {
      await loadComparison();
      return;
    }

    const imported = await importSharedSelection(rawIds);

    if (imported && route.query.ids === rawIds) {
      await router.replace({
        name: "compare",
        query: {},
      });
    }
  },
  { immediate: true }
);

</script>

<template>
  <section class="compare-page">
    <RouterLink to="/discovery" class="back-link">
      <ArrowLeft :size="17" />
      Back to Discovery
    </RouterLink>

    <div class="page-heading">
      <h1>Compare games</h1>

      <p>
        Compare pricing, performance and player activity.
      </p>
    </div>

    <div v-if="loading" class="loading-panel">
      Loading comparison...
    </div>

    <EmptyState
      v-else-if="error"
      variant="error"
      title="Unable to compare games"
      :description="error"
      action-label="Try again"
      @action="loadComparison"
    />

    <div v-else-if="!games.length" class="empty-panel">
      <EmptyState
        title="No games selected"
        description="Add games from Discovery to build your comparison list."
      />

      <RouterLink
        to="/discovery"
        class="primary-link"
      >
        Browse games
      </RouterLink>
    </div>

    
    <template v-else>
      <div class="comparison-heading">
        <div class="comparison-status">
          <p class="result-count">
            {{ games.length }} / {{ compare.maxGames }} games selected
          </p>

          <span
            v-if="games.length === 1"
            class="comparison-hint"
          >
            Add another game to start comparing.
          </span>

          <span
            v-else
            class="comparison-hint"
          >
            Scroll horizontally if needed
          </span>
        </div>

        <div class="comparison-actions">
          <RouterLink
            v-if="!compare.isFull"
            to="/discovery"
            class="secondary-button"
          >
            + Add more games
          </RouterLink>

          <button
            type="button"
            class="secondary-button clear-button"
            @click="compare.clear()"
          >
            Clear all
          </button>
        </div>
      </div>

      <ComparisonTable
        :games="games"
        @remove="compare.remove"
      />

      <ComparisonCharts :games="games" />
    </template>
  </section>
</template>

<style scoped>
.compare-page {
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
}

.back-link:hover {
  color: var(--color-primary-hover);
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

.page-heading p,
.result-count {
  color: var(--color-text-secondary);
}

.loading-panel {
  min-height: 320px;
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
}

.empty-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.primary-link {
  align-self: center;
  padding: 12px 20px;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-bg);
  font-size: var(--font-sm);
  font-weight: 600;
}

.primary-link:hover {
  background: var(--color-primary-hover);
}

.comparison-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.comparison-hint {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
}

.comparison-status {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comparison-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.secondary-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font-size: var(--font-sm);
  cursor: pointer;
  transition: all var(--duration-fast);
}

.secondary-button:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-hover);
}

.clear-button:hover {
  color: var(--color-danger);
  border-color: var(--color-danger);
}

</style>
