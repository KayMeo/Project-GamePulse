import {
  ref,
  watch,
  onScopeDispose,
} from "vue";

import {
  compareGames,
  getGameDetail,
} from "../api/catalog.api";

import { useCompareStore } from "../stores/compare.store";
import type { GameDetail } from "../types/catalog";

function parseSharedIds(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Invalid comparison URL.");
  }

  const ids = raw.split(",").map((id) => id.trim());

  if (ids.length < 1 || ids.length > 4) {
    throw new Error("Select between 1 and 4 games.");
  }

  if (
    ids.some(
      (id) =>
        !/^[1-9]\d*$/.test(id) ||
        !Number.isSafeInteger(Number(id))
    )
  ) {
    throw new Error("Invalid game IDs.");
  }

  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate games are not allowed.");
  }

  return ids;
}

export function useCompare() {
  const compare = useCompareStore();

  const games = ref<GameDetail[]>([]);
  const loading = ref(false);
  const error = ref("");

  let controller: AbortController | undefined;

  async function fetchGames(
    ids: string[],
    signal: AbortSignal
  ): Promise<GameDetail[]> {
    if (ids.length === 0) return [];

    if (ids.length === 1) {
      const response = await getGameDetail(
        ids[0]!,
        signal
      );

      return [response.data];
    }

    const response = await compareGames(ids, signal);

    return response.games;
  }

  async function loadComparison() {
    controller?.abort();

    const request = new AbortController();
    controller = request;

    const ids = [...compare.ids];

    error.value = "";

    if (!ids.length) {
      games.value = [];
      loading.value = false;
      return;
    }

    loading.value = true;

    try {
      const result = await fetchGames(
        ids,
        request.signal
      );

      if (request.signal.aborted) return;

      games.value = result;
    } catch (err) {
      if (request.signal.aborted) return;

      games.value = [];

      error.value =
        err instanceof Error
          ? err.message
          : "Failed to load comparison.";
    } finally {
      if (!request.signal.aborted) {
        loading.value = false;
      }
    }
  }

  async function importSharedSelection(
    raw: unknown
  ): Promise<boolean> {
    controller?.abort();

    const request = new AbortController();
    controller = request;

    loading.value = true;
    error.value = "";

    try {
      const ids = parseSharedIds(raw);

      const result = await fetchGames(
        ids,
        request.signal
      );

      if (request.signal.aborted) return false;

      games.value = result;

      compare.replaceGames(result);

      return true;
    } catch (err) {
      if (request.signal.aborted) return false;

      games.value = [];

      error.value =
        err instanceof Error
          ? err.message
          : "Invalid shared comparison.";

      return false;
    } finally {
      if (!request.signal.aborted) {
        loading.value = false;
      }
    }
  }

  watch(
    () => compare.ids.join(","),
    () => {
      void loadComparison();
    }
  );

  onScopeDispose(() => {
    controller?.abort();
  });

  return {
    games,
    loading,
    error,
    loadComparison,
    importSharedSelection,
  };
}
