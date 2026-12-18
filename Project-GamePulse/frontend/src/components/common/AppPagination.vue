<script setup lang="ts">
import { computed } from "vue";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";

const props = defineProps<{
  page: number;
  totalPages: number;
}>();

const emit = defineEmits<{
  change: [page: number];
}>();

const visiblePages = computed(() => {
  const start = Math.max(
    1,
    Math.min(props.page - 2, props.totalPages - 4)
  );

  const end = Math.min(props.totalPages, start + 4);

  return Array.from(
    { length: end - start + 1 },
    (_, index) => start + index
  );
});
</script>

<template>
  <nav
    v-if="totalPages > 1"
    class="pagination"
    aria-label="Pagination"
  >
    <button
      :disabled="page <= 1"
      aria-label="Previous page"
      @click="emit('change', page - 1)"
    >
      <ChevronLeft :size="18" />
    </button>

    <template v-if="visiblePages[0] !== 1">
      <button @click="emit('change', 1)">1</button>
      <span class="ellipsis">...</span>
    </template>

    <button
      v-for="item in visiblePages"
      :key="item"
      :class="{ active: item === page }"
      :aria-current="item === page ? 'page' : undefined"
      @click="emit('change', item)"
    >
      {{ item }}
    </button>

    <template
      v-if="visiblePages[visiblePages.length - 1] !== totalPages"
    >
      <span class="ellipsis">...</span>

      <button @click="emit('change', totalPages)">
        {{ totalPages }}
      </button>
    </template>

    <button
      :disabled="page >= totalPages"
      aria-label="Next page"
      @click="emit('change', page + 1)"
    >
      <ChevronRight :size="18" />
    </button>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px 0;
}

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 36px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
  transition:
    background var(--duration-fast),
    color var(--duration-fast);
}

button:hover:not(:disabled) {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

button.active {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary-hover);
}

button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.ellipsis {
  padding: 0 4px;
  color: var(--color-text-muted);
}
</style>
