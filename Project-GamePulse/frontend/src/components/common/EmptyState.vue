<script setup lang="ts">
import { SearchX, AlertCircle } from "lucide-vue-next";

defineProps<{
  title: string;
  description: string;
  actionLabel?: string;
  variant?: "empty" | "error";
}>();

const emit = defineEmits<{
  action: [];
}>();
</script>

<template>
  <div class="empty-state" :role="variant === 'error' ? 'alert' : undefined">
    <div class="icon-container">
      <AlertCircle
        v-if="variant === 'error'"
        :size="30"
        class="error-icon"
      />

      <SearchX v-else :size="30" />
    </div>

    <h2>{{ title }}</h2>

    <p>{{ description }}</p>

    <button
      v-if="actionLabel"
      type="button"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>

<style scoped>
.empty-state {
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  text-align: center;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-lg);
}

.icon-container {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  margin-bottom: 8px;
  border-radius: 16px;
  background: var(--color-surface);
  color: var(--color-text-muted);
}

.error-icon {
  color: var(--color-danger);
}

h2 {
  font-size: var(--font-lg);
  font-weight: 600;
}

p {
  max-width: 400px;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  line-height: 1.6;
}

button {
  margin-top: 8px;
  padding: 10px 18px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
  transition:
    background var(--duration-fast),
    border-color var(--duration-fast);
}

button:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-hover);
}
</style>
