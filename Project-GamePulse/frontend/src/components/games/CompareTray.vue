<script setup lang="ts">
import { useRouter } from "vue-router";
import {
  GitCompareArrows,
  ArrowRight,
  X,
} from "lucide-vue-next";

import { useCompareStore } from "../../stores/compare.store";

const compare = useCompareStore();
const router = useRouter();

function goToCompare() {
  router.push({ name: "compare" });
}
</script>

<template>
  <Transition name="tray">
    <aside v-if="compare.count > 0" class="compare-tray">
      <div class="tray-header">
        <div class="tray-title">
          <GitCompareArrows :size="20" />
          <strong>Compare games</strong>
        </div>

        <span class="count">
          {{ compare.count }} / {{ compare.maxGames }} selected
        </span>
      </div>

      <div class="selected-games">
        <div
          v-for="game in compare.games"
          :key="game.game_id"
          class="game-chip"
        >
          <span>{{ game.name }}</span>

          <button
            type="button"
            :aria-label="`Remove ${game.name}`"
            @click="compare.remove(game.game_id)"
          >
            <X :size="15" />
          </button>
        </div>
      </div>

      <div class="tray-actions">
        <button
          type="button"
          class="clear-button"
          @click="compare.clear"
        >
          Clear all
        </button>

        <button
          type="button"
          class="compare-button"
          @click="goToCompare"
        >
          View comparison
          <ArrowRight :size="17" />
        </button>
      </div>

      <p v-if="!compare.canCompare" class="hint">
        Select at least 2 games to compare.
      </p>
    </aside>
  </Transition>
</template>

<style scoped>
.compare-tray {
  position: fixed;
  right: 32px;
  bottom: 24px;
  left: calc(var(--sidebar-width) + 32px);
  max-width: 800px;
  margin-inline: auto;
  z-index: 30;

  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px;

  background: var(--color-surface);
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-lg);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25);
}

.tray-header,
.tray-title,
.tray-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tray-header,
.tray-actions {
  justify-content: space-between;
}

.tray-title svg {
  color: var(--color-primary);
}

.tray-title strong {
  font-size: var(--font-sm);
  font-weight: 600;
}

.count,
.hint {
  font-size: var(--font-xs);
  color: var(--color-text-muted);
}

.selected-games {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.game-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-active);
  font-size: var(--font-xs);
}

.game-chip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.game-chip button {
  display: grid;
  place-items: center;
  padding: 3px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}

.game-chip button:hover {
  color: var(--color-danger);
}

.clear-button {
  padding: 8px 0;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
}

.clear-button:hover {
  color: var(--color-text);
}

.compare-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: none;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-bg);
  font-size: var(--font-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--duration-fast),
    opacity var(--duration-fast);
}

.compare-button:hover:not(:disabled) {
  background: var(--color-primary-hover);
}

.compare-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tray-enter-active,
.tray-leave-active {
  transition:
    opacity var(--duration-normal),
    transform var(--duration-normal) var(--ease-out);
}

.tray-enter-from,
.tray-leave-to {
  opacity: 0;
  transform: translateY(16px);
}

@media (max-width: 768px) {
  .compare-tray {
    left: 76px;
    right: 12px;
    bottom: 12px;
    padding: 14px;
  }

  .tray-header {
    flex-wrap: wrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tray-enter-active,
  .tray-leave-active {
    transition: none;
  }
}
</style>
