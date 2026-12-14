import { computed } from "vue";
import type { Ref } from "vue";

import type {
  PriceHistoryEntry,
  PlayerHistoryEntry,
  ReviewHistoryEntry,
} from "../types/catalog";

const colors = [
  "#818cf8",
  "#4ade80",
  "#fbbf24",
  "#38bdf8",
  "#f472b6",
  "#fb923c",
];

interface ChartPoint {
  x: number;
  y: number;
}

interface ChartSeries {
  label: string;
  color: string;
  points: ChartPoint[];
  stepped?: boolean;
  fill?: boolean;
}

function createPoint(
  date: string,
  value: number | string | null
): ChartPoint | null {
  if (value === null || value === "") {
    return null;
  }

  const x = new Date(date).getTime();
  const y = Number(value);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

function validPoints(
  points: (ChartPoint | null)[]
): ChartPoint[] {
  return points
    .filter((point): point is ChartPoint => point !== null)
    .sort((a, b) => a.x - b.x);
}

export function useHistoryCharts(
  prices: Ref<PriceHistoryEntry[]>,
  players: Ref<PlayerHistoryEntry[]>,
  reviews: Ref<ReviewHistoryEntry[]>
) {
  const playerSeries = computed<ChartSeries[]>(() => [
    {
      label: "Concurrent players",
      color: "#818cf8",
      fill: true,

      points: validPoints(
        players.value.map((entry) =>
          createPoint(
            entry.observed_at,
            entry.player_count
          )
        )
      ),
    },
  ]);

  const reviewSeries = computed<ChartSeries[]>(() => [
    {
      label: "Positive reviews",
      color: "#4ade80",

      points: validPoints(
        reviews.value.map((entry) =>
          createPoint(
            entry.snapshot_date,
            entry.total_positive
          )
        )
      ),
    },
    {
      label: "Negative reviews",
      color: "#f87171",

      points: validPoints(
        reviews.value.map((entry) =>
          createPoint(
            entry.snapshot_date,
            entry.total_negative
          )
        )
      ),
    },
  ]);

  const priceCharts = computed(() => {
    const groups = new Map<
      string,
      Map<string, ChartPoint[]>
    >();

    for (const entry of prices.value) {
      const point = createPoint(
        entry.valid_from,
        entry.price
      );

      if (!point) continue;

      const currency = entry.currency;

      const source =
        `Store ${entry.store_id} · ${entry.country_code}`;

      let sources = groups.get(currency);

      if (!sources) {
        sources = new Map();
        groups.set(currency, sources);
      }

      let points = sources.get(source);

      if (!points) {
        points = [];
        sources.set(source, points);
      }

      points.push(point);
    }

    return Array.from(
      groups.entries(),
      ([currency, sources]) => ({
        currency,

        series: Array.from(
          sources.entries(),
          ([label, points], index): ChartSeries => ({
            label,
            color: colors[index % colors.length] ?? "#818cf8",
            points: points.sort((a, b) => a.x - b.x),
            stepped: true,
          })
        ),
      })
    );
  });

  return {
    playerSeries,
    reviewSeries,
    priceCharts,
  };
}
