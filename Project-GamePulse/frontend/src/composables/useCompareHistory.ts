import {
  ref,
  computed,
  watch,
  onScopeDispose,
} from "vue";

import type { Ref } from "vue";

import {
  getPlayerHistory,
  getPriceHistory,
  getReviewHistory,
} from "../api/catalog.api";

import type {
  GameDetail,
  PlayerHistoryEntry,
  PriceHistoryEntry,
  ReviewHistoryEntry,
} from "../types/catalog";

interface GameHistory {
  players: PlayerHistoryEntry[];
  prices: PriceHistoryEntry[];
  reviews: ReviewHistoryEntry[];
}

interface ChartPoint {
  x: number;
  y: number;
}

interface ChartSeries {
  label: string;
  color: string;
  points: ChartPoint[];
  stepped?: boolean;
}

const colors = [
  "#818cf8",
  "#4ade80",
  "#fbbf24",
  "#38bdf8",
];

function createPoints<T>(
  entries: T[],
  getDate: (entry: T) => string,
  getValue: (entry: T) => number | string | null
): ChartPoint[] {
  const points: ChartPoint[] = [];

  for (const entry of entries) {
    const raw = getValue(entry);

    if (raw === null || raw === "") continue;

    const x = new Date(getDate(entry)).getTime();
    const y = Number(raw);

    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x, y });
    }
  }

  return points.sort((a, b) => a.x - b.x);
}

export function useCompareHistory(
  games: Ref<GameDetail[]>
) {
  const history = ref<Record<string, GameHistory>>({});
  const loading = ref(false);
  const errors = ref<string[]>([]);

  const cache = new Map<string, GameHistory>();

  let controller: AbortController | undefined;

  async function loadHistory() {
    controller?.abort();

    const request = new AbortController();
    controller = request;

    const selected = [...games.value];

    errors.value = [];

    if (selected.length < 2) {
      history.value = {};
      loading.value = false;
      return;
    }

    loading.value = true;

    const result: Record<string, GameHistory> = {};
    const failures: string[] = [];

    await Promise.all(
      selected.map(async (game) => {
        const id = game.game_id;

        const cached = cache.get(id);

        if (cached) {
          result[id] = cached;
          return;
        }

        const [players, prices, reviews] =
          await Promise.allSettled([
            getPlayerHistory(id, request.signal),
            getPriceHistory(id, request.signal),
            getReviewHistory(id, request.signal),
          ]);

        if (request.signal.aborted) return;

        const data: GameHistory = {
          players:
            players.status === "fulfilled"
              ? players.value.data
              : [],

          prices:
            prices.status === "fulfilled"
              ? prices.value.data
              : [],

          reviews:
            reviews.status === "fulfilled"
              ? reviews.value.data
              : [],
        };

        result[id] = data;

        if (
          players.status === "fulfilled" &&
          prices.status === "fulfilled" &&
          reviews.status === "fulfilled"
        ) {
          cache.set(id, data);
        } else {
          failures.push(
            `${game.name}: some history data could not be loaded.`
          );
        }
      })
    );

    if (request.signal.aborted) return;

    history.value = result;
    errors.value = failures;
    loading.value = false;
  }

  function retryHistory() {
    cache.clear();
    void loadHistory();
  }

  const playerSeries = computed<ChartSeries[]>(() =>
    games.value
      .map((game, index) => ({
        label: game.name,
        color: colors[index % colors.length] ?? "#818cf8",

        points: createPoints(
          history.value[game.game_id]?.players ?? [],
          (entry) => entry.observed_at,
          (entry) => entry.player_count
        ),
      }))
      .filter((series) => series.points.length > 0)
  );

  const reviewSeries = computed<ChartSeries[]>(() =>
    games.value
      .map((game, index) => ({
        label: game.name,
        color: colors[index % colors.length] ?? "#818cf8",

        points: createPoints(
          history.value[game.game_id]?.reviews ?? [],
          (entry) => entry.snapshot_date,
          (entry) => {
            const positive = Number(entry.total_positive);
            const total = Number(entry.total_reviews);

            if (
              entry.total_positive == null ||
              entry.total_reviews == null ||
              total <= 0 ||
              positive < 0 ||
              positive > total
            ) {
              return null;
            }

            return (positive / total) * 100;
          }
        ),
      }))
      .filter((series) => series.points.length > 0)
  );

  const priceCharts = computed(() => {
    const groups = new Map<
      string,
      {
        label: string;
        currency: string;
        series: ChartSeries[];
      }
    >();

    games.value.forEach((game, index) => {
      const entries =
        history.value[game.game_id]?.prices ?? [];

      const sources = new Map<
        string,
        PriceHistoryEntry[]
      >();

      for (const entry of entries) {
        const key = [
          entry.store_id,
          entry.country_code,
          entry.currency,
        ].join("|");

        const source = sources.get(key) ?? [];

        source.push(entry);
        sources.set(key, source);
      }

      for (const [key, source] of sources) {
        const first = source[0];

        if (!first) continue;

        const points = createPoints(
          source,
          (entry) => entry.valid_from,
          (entry) => entry.price
        );

        if (!points.length) continue;

        let group = groups.get(key);

        if (!group) {
          group = {
            label:
              `Store ${first.store_id} · ` +
              `${first.country_code} · ${first.currency}`,

            currency: first.currency,
            series: [],
          };

          groups.set(key, group);
        }

        group.series.push({
          label: game.name,
          color:
            colors[index % colors.length] ?? "#818cf8",
          points,
          stepped: true,
        });
      }
    });

    return Array.from(groups.values());
  });

  watch(
    () => games.value.map((game) => game.game_id).join(","),
    () => {
      void loadHistory();
    },
    { immediate: true }
  );

  onScopeDispose(() => {
    controller?.abort();
  });

  return {
    loading,
    errors,
    playerSeries,
    reviewSeries,
    priceCharts,
    retryHistory,
  };
}
