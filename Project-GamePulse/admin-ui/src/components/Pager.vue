<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { Meta } from '../api';

const props = defineProps<{ meta: Meta }>();
const route = useRoute();
const router = useRouter();
const pages = computed(() => Math.max(1, Math.ceil(props.meta.total / props.meta.pageSize)));
const go = (page: number) => router.push({ query: { ...route.query, page: String(page) } });
</script>

<template>
  <nav class="pager" aria-label="Pagination">
    <button type="button" :disabled="meta.page <= 1" @click="go(meta.page - 1)">Previous</button>
    <span>Page {{ meta.page }} of {{ pages }} · {{ meta.total }} total</span>
    <button type="button" :disabled="meta.page >= pages" @click="go(meta.page + 1)">Next</button>
  </nav>
</template>
