<script setup lang="ts">
defineProps<{
  loading: boolean;
  error: string;
  hasData: boolean;
  empty?: boolean;
  emptyText?: string;
}>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <p v-if="error" class="notice bad" role="alert">
    {{ error }} <button type="button" @click="$emit('retry')">Try again</button>
  </p>
  <p v-else-if="loading && !hasData" class="notice">Loading…</p>
  <p v-else-if="empty" class="notice">{{ emptyText ?? 'No data yet.' }}</p>
  <slot v-else-if="hasData" />
</template>
