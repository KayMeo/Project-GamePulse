<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  description?: string;
  tone?: "default" | "success" | "danger";
}>();
</script>

<template>
  <article class="metric-card">
    <span class="label">{{ label }}</span>

    <strong class="value" :class="tone">
      {{ value }}
    </strong>

    <span v-if="description" class="description">
      {{ description }}
    </span>
  </article>
</template>

<style scoped>
.metric-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 20px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition: border-color var(--duration-fast);
}

.metric-card:hover {
  border-color: var(--color-border-hover);
}

.label {
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
}

.value {
  font-size: var(--font-xl);
  font-weight: 650;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.value.success {
  color: var(--color-success);
}

.value.danger {
  color: var(--color-danger);
}

.description {
  color: var(--color-text-muted);
  font-size: var(--font-xs);
  line-height: 1.5;
}
</style>
