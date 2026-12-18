<script setup lang="ts">
import { computed } from "vue";
import { Line } from "vue-chartjs";

import {
  Chart as ChartJS,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

import type {
  ChartData,
  ChartOptions,
} from "chart.js";

ChartJS.register(
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

interface ChartSeries {
  label: string;
  color: string;
  points: {
    x: number;
    y: number;
  }[];
  stepped?: boolean;
  fill?: boolean;
}

const props = defineProps<{
  series: ChartSeries[];
  currency?: string;
  height?: number;
  percentage?: boolean;
  showLegend?: boolean;
}>();

function formatValue(value: number): string {
  if (props.percentage) {
    return `${value.toFixed(1)}%`;
  }

  if (props.currency) {
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: props.currency,
      }).format(value);
    } catch {
      return `${value} ${props.currency}`;
    }
  }

  return new Intl.NumberFormat("en-US").format(value);
}

function formatTimestamp(
  value: number,
  detailed = false
): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(detailed
      ? { hour: "2-digit", minute: "2-digit" }
      : {}),
    timeZone: "UTC",
  }).format(new Date(value));
}

const chartData = computed<
  ChartData<"line", { x: number; y: number }[]>
>(() => ({
  datasets: props.series.map((series) => ({
    label: series.label,
    data: series.points,
    borderColor: series.color,
    backgroundColor: `${series.color}18`,
    borderWidth: 2,
    pointRadius: series.points.length <= 30 ? 3 : 0,
    pointHoverRadius: 5,
    pointHitRadius: 10,
    tension: 0,
    stepped: series.stepped ? "after" : false,
    fill: series.fill ?? false,
  })),
}));

const chartOptions = computed<ChartOptions<"line">>(
  () => ({
    responsive: true,
    maintainAspectRatio: false,

    animation: window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
      ? false
      : { duration: 250 },

    interaction: {
      mode: "nearest",
      intersect: false,
    },

    plugins: {
      legend: {
        display: props.showLegend ?? (props.series.length > 1),
        position: "top",
        align: "start",
        labels: {
          color: "#9ca3af",
          usePointStyle: true,
          boxWidth: 8,
          padding: 16,
        },
      },

      tooltip: {
        backgroundColor: "#222630",
        titleColor: "#f1f3f5",
        bodyColor: "#f1f3f5",
        borderColor: "#404653",
        borderWidth: 1,
        padding: 12,

        callbacks: {
          title(items) {
            const value = items[0]?.parsed.x;

            return typeof value === "number"
              ? `${formatTimestamp(value, true)} UTC`
              : "";
          },

          label(context) {
            const value = context.parsed.y;

            return `${context.dataset.label}: ${
              typeof value === "number"
                ? formatValue(value)
                : "N/A"
            }`;
          },
        },
      },
    },

    scales: {
      x: {
        type: "linear",

        grid: {
          display: false,
        },

        border: {
          color: "#292d35",
        },

        ticks: {
          color: "#858d9b",
          maxTicksLimit: 5,
          maxRotation: 0,

          callback(value) {
            return formatTimestamp(Number(value));
          },
        },
      },

      y: {
        beginAtZero: true, ...(props.percentage ? { max: 100 } : {}),

        border: {
          display: false,
        },

        grid: {
          color: "#292d35",
        },

        ticks: {
          color: "#858d9b",
          maxTicksLimit: 6,

          callback(value) {
            return formatValue(Number(value));
          },
        },
      },
    },
  })
);
</script>

<template>
  <div
    class="history-chart"
    :style="{ height: `${height ?? 260}px` }"
  >
    <Line
      :data="chartData"
      :options="chartOptions"
    />
  </div>
</template>

<style scoped>
.history-chart {
  position: relative;
  width: 100%;
  min-width: 0;
}
</style>
