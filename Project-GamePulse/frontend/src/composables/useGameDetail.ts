import {
  ref,
  watch,
  onScopeDispose,
} from "vue";

import {
  getGameDetail,
  getPriceHistory,
  getPlayerHistory,
  getReviewHistory,
} from "../api/catalog.api";

import type {
  GameDetail,
  PriceHistoryEntry,
  PlayerHistoryEntry,
  ReviewHistoryEntry,
} from "../types/catalog";

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Failed to load data";
}

export function useGameDetail(getGameId: () => string) {
  const game = ref<GameDetail | null>(null);

  const prices = ref<PriceHistoryEntry[]>([]);
  const players = ref<PlayerHistoryEntry[]>([]);
  const reviews = ref<ReviewHistoryEntry[]>([]);

  const loading = ref(true);
  const historyLoading = ref(true);

  const error = ref("");

  const historyErrors = ref({
    prices: "",
    players: "",
    reviews: "",
  });

  let controller: AbortController | undefined;

  async function loadGame() {
    controller?.abort();

    const request = new AbortController();
    controller = request;

    const gameId = getGameId();
    const signal = request.signal;

    game.value = null;
    prices.value = [];
    players.value = [];
    reviews.value = [];

    loading.value = true;
    historyLoading.value = true;

    error.value = "";

    historyErrors.value = {
      prices: "",
      players: "",
      reviews: "",
    };

    const detailTask = getGameDetail(gameId, signal)
      .then((response) => {
        if (!signal.aborted) {
          game.value = response.data;
        }
      })
      .catch((err) => {
        if (!signal.aborted) {
          error.value = getErrorMessage(err);
        }
      })
      .finally(() => {
        if (!signal.aborted) {
          loading.value = false;
        }
      });

    const historyTask = Promise.allSettled([
      getPriceHistory(gameId, signal),
      getPlayerHistory(gameId, signal),
      getReviewHistory(gameId, signal),
    ]).then(([priceResult, playerResult, reviewResult]) => {
      if (signal.aborted) return;

      if (priceResult.status === "fulfilled") {
        prices.value = priceResult.value.data;
      } else {
        historyErrors.value.prices =
          getErrorMessage(priceResult.reason);
      }

      if (playerResult.status === "fulfilled") {
        players.value = playerResult.value.data;
      } else {
        historyErrors.value.players =
          getErrorMessage(playerResult.reason);
      }

      if (reviewResult.status === "fulfilled") {
        reviews.value = reviewResult.value.data;
      } else {
        historyErrors.value.reviews =
          getErrorMessage(reviewResult.reason);
      }

      historyLoading.value = false;
    });

    await Promise.all([detailTask, historyTask]);
  }

  watch(
    getGameId,
    () => {
      void loadGame();
    },
    { immediate: true }
  );

  onScopeDispose(() => {
    controller?.abort();
  });

  return {
    game,
    prices,
    players,
    reviews,
    loading,
    historyLoading,
    error,
    historyErrors,
    loadGame,
  };
}
