import { defineStore } from "pinia";
import { ref, computed, watch } from "vue";
import type { GameSummary } from "../types/catalog";

const STORAGE_KEY = "gamepulse.compare.v1";
const MAX_GAMES = 4;

function restoreGames(): GameSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();

    return parsed
      .filter((game): game is GameSummary => {
        if (
          !game ||
          typeof game.game_id !== "string" ||
          !/^[1-9]\d*$/.test(game.game_id) ||
          !Number.isSafeInteger(Number(game.game_id)) ||
          typeof game.name !== "string" ||
          seen.has(game.game_id)
        ) {
          return false;
        }

        seen.add(game.game_id);

        return true;
      })
      .slice(0, MAX_GAMES);
  } catch {
    return [];
  }
}

export const useCompareStore = defineStore("compare", () => {
  const games = ref<GameSummary[]>(restoreGames());

  const maxGames = MAX_GAMES;

  const count = computed(() => games.value.length);

  const isFull = computed(
    () => count.value >= maxGames
  );

  const canCompare = computed(
    () => count.value >= 2
  );

  const ids = computed(() =>
    games.value.map((game) => game.game_id)
  );

  function isSelected(gameId: string): boolean {
    return games.value.some(
      (game) => game.game_id === gameId
    );
  }

  function add(game: GameSummary) {
    if (isFull.value || isSelected(game.game_id)) {
      return;
    }

    games.value.push(game);
  }

  function remove(gameId: string) {
    games.value = games.value.filter(
      (game) => game.game_id !== gameId
    );
  }

  function toggle(game: GameSummary) {
    if (isSelected(game.game_id)) {
      remove(game.game_id);
    } else {
      add(game);
    }
  }

  function replaceGames(items: GameSummary[]) {
    const unique = new Map<string, GameSummary>();

    for (const game of items) {
      unique.set(game.game_id, game);
    }

    games.value = Array.from(unique.values())
      .slice(0, maxGames);
  }

  function clear() {
    games.value = [];
  }

  watch(
    games,
    (items) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(items)
        );
      } catch {
        // Keep in-memory selection if storage is unavailable.
      }
    },
    {
      deep: true,
      flush: "sync",
    }
  );

  return {
    games,
    maxGames,
    count,
    isFull,
    canCompare,
    ids,
    isSelected,
    add,
    remove,
    toggle,
    replaceGames,
    clear,
  };
});
