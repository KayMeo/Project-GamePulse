<script setup lang="ts">
import { computed } from "vue";
import { Bar } from "vue-chartjs";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";

import type {
  ChartData,
  ChartOptions,
} from "chart.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend
);

const props = defineProps<{
  labels: string[];
  values: number[];
  label: string;
  color?: string;
  height?: number;
}>();

const chartData = computed<ChartData<"bar">>(() => ({
  labels: props.labels,
  datasets: [
    {
      label: props.label,
      data: props.values,
      backgroundColor: props.color ?? "#818cf8",
      borderRadius: 5,
      maxBarThickness: 48,
    },
  ],
}));

const chartOptions: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,

  animation: window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches
    ? false
    : { duration: 250 },

  plugins: {
    legend: {
      display: false,
    },
  },

  scales: {
    x: {
      grid: {
        display: false,
      },
      ticks: {
        color: "#9ca3af",
        maxRotation: 45,
      },
    },
    y: {
      beginAtZero: true,
      grid: {
        color: "#292d35",
      },
      ticks: {
        color: "#9ca3af",
        precision: 0,
      },
    },
  },
};
</script>

<template>
  <div
    class="distribution-chart"
    :style="{ height: `${height ?? 260}px` }"
  >
    <Bar
      :data="chartData"
      :options="chartOptions"
    />
  </div>
</template>

<style scoped>
.distribution-chart {
  position: relative;
  width: 100%;
  min-width: 0;
}
</style>
