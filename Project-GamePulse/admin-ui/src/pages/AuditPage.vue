<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { api, type AuditEntry, type Meta } from '../api';
import LoadState from '../components/LoadState.vue';
import Pager from '../components/Pager.vue';
import { dateTime } from '../format';
import { useLoad } from '../useLoad';

const route = useRoute();
const page = computed(() => Number(route.query.page) || 1);
const log = useLoad(
  () => api<{ data: AuditEntry[]; meta: Meta }>(`/audit?page=${page.value}`),
  [page],
);
</script>

<template>
  <h1>Audit log</h1>
  <LoadState
    :loading="log.loading.value"
    :error="log.error.value"
    :has-data="!!log.data.value"
    :empty="log.data.value?.meta.total === 0"
    @retry="log.reload"
  >
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>User</th>
            <th>Action</th>
            <th>Target</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in log.data.value!.data" :key="e.auditId">
            <td>{{ dateTime(e.at) }}</td>
            <td>{{ e.username }}</td>
            <td>{{ e.action.replace(/_/g, ' ') }}</td>
            <td class="wrap">{{ e.target ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <Pager :meta="log.data.value!.meta" />
  </LoadState>
</template>
