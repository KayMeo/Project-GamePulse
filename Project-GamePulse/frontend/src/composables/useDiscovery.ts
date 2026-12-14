import {
  ref,
  computed,
  watch,
  onScopeDispose,
} from "vue";

import { getGames } from "../api/catalog.api";

import type {
  GameSummary,
  GameSort,
} from "../types/catalog";

export function useDiscovery() {
  const games = ref<GameSummary[]>([]);
  const loading = ref(true);
  const error = ref("");

  const search = ref("");
  const genre = ref("");
  const price = ref("");
  const sort = ref<GameSort>("players");

  const page = ref(1);
  const limit = ref(20);
  const total = ref(0);

  const totalPages = computed(() =>
    Math.max(1, Math.ceil(total.value / limit.value))
  );

  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function loadGames() {
    clearTimeout(timer);

    controller?.abort();

    const request = new AbortController();
    controller = request;

    loading.value = true;
    error.value = "";

    try {
      const response = await getGames(
        {
          search: search.value,
          genre: genre.value || undefined,
          free:
            price.value === ""
              ? undefined
              : price.value === "free",
          sort: sort.value,
          page: page.value,
          limit: limit.value,
        },
        request.signal
      );

      if (request.signal.aborted) return;

      games.value = response.data;
      total.value = response.pagination.total;
    } catch (err) {
      if (request.signal.aborted) return;

      error.value =
        err instanceof Error
          ? err.message
          : "Failed to load games";
    } finally {
      if (controller === request && !request.signal.aborted) {
        loading.value = false;
      }
    }
  }

  watch(
    [search, genre, price, sort],
    (current, previous) => {
      page.value = 1;

      clearTimeout(timer);
      controller?.abort();

      loading.value = true;
      error.value = "";

      const searchChanged = current[0] !== previous[0];

      timer = setTimeout(
        loadGames,
        searchChanged ? 350 : 0
      );
    }
  );

  function goToPage(nextPage: number) {
    if (
      nextPage < 1 ||
      nextPage > totalPages.value ||
      nextPage === page.value
    ) {
      return;
    }

    page.value = nextPage;
    void loadGames();
  }

  onScopeDispose(() => {
    clearTimeout(timer);
    controller?.abort();
  });

  void loadGames();

  return {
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
  };
}
