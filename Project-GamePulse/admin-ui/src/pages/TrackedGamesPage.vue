<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, type Meta, type TrackedGame } from '../api';
import { useAuth } from '../auth';
import LoadState from '../components/LoadState.vue';
import Pager from '../components/Pager.vue';
import { useLoad } from '../useLoad';

const auth = useAuth();
const route = useRoute();
const router = useRouter();

const query = computed(() => {
  const params = new URLSearchParams();
  for (const key of ['search', 'active', 'page']) {
    const value = route.query[key];
    if (typeof value === 'string' && value) params.set(key, value);
  }
  return params.toString();
});
const games = useLoad(
  () => api<{ data: TrackedGame[]; meta: Meta }>(`/tracked-games?${query.value}`),
  [query],
);

const search = ref(String(route.query.search ?? ''));
watch(
  () => route.query.search,
  (value) => (search.value = String(value ?? '')),
);
const applyFilter = (key: string, value: string) =>
  router.push({ query: { ...route.query, [key]: value || undefined, page: undefined } });

const form = reactive({ steamAppid: '', name: '', trackingGroup: 'top_reviews' });
const actionError = ref('');
const message = ref('');
const busy = ref(false);

async function act(action: () => Promise<unknown>, done: string) {
  busy.value = true;
  actionError.value = '';
  message.value = '';
  try {
    await action();
    message.value = done;
    await games.reload();
    return true;
  } catch (caught) {
    actionError.value = caught instanceof Error ? caught.message : 'Action failed.';
    return false;
  } finally {
    busy.value = false;
  }
}

async function add() {
  const added = await act(
    () =>
      api('/tracked-games', 'POST', {
        steamAppid: Number(form.steamAppid),
        name: form.name,
        trackingGroup: form.trackingGroup,
      }),
    `Added ${form.name}.`,
  );
  if (added) Object.assign(form, { steamAppid: '', name: '' });
}

function toggle(game: TrackedGame) {
  const verb = game.isActive ? 'Stop tracking' : 'Resume tracking';
  if (!window.confirm(`${verb} ${game.name}?`)) return;
  void act(
    () => api(`/tracked-games/${game.steamAppid}`, 'PATCH', { isActive: !game.isActive }),
    `${game.name} updated.`,
  );
}
</script>

<template>
  <h1>Tracked games</h1>

  <form v-if="auth.can('admin')" class="card filters" @submit.prevent="add">
    <label>Steam app ID <input v-model="form.steamAppid" type="number" min="1" required /></label>
    <label>Name <input v-model="form.name" maxlength="200" required /></label>
    <label>
      Group
      <select v-model="form.trackingGroup">
        <option value="top_reviews">Top reviews</option>
        <option value="new_release">New release</option>
      </select>
    </label>
    <button class="primary" :disabled="busy">Add game</button>
  </form>

  <form class="filters" @submit.prevent="applyFilter('search', search.trim())">
    <label>Search <input v-model="search" type="search" placeholder="Name or app ID" /></label>
    <label>
      Tracking
      <select
        :value="route.query.active ?? ''"
        @change="applyFilter('active', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">All</option>
        <option value="true">Active</option>
        <option value="false">Stopped</option>
      </select>
    </label>
    <button>Search</button>
  </form>

  <p v-if="actionError" class="notice bad" role="alert">{{ actionError }}</p>
  <p v-if="message" class="notice" role="status">{{ message }}</p>

  <LoadState
    :loading="games.loading.value"
    :error="games.error.value"
    :has-data="!!games.data.value"
    :empty="games.data.value?.meta.total === 0"
    empty-text="No tracked games match."
    @retry="games.reload"
  >
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>App ID</th>
            <th>Name</th>
            <th>Group</th>
            <th>Since</th>
            <th>Tracking</th>
            <th>Updated by</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in games.data.value!.data" :key="g.steamAppid">
            <td>{{ g.steamAppid }}</td>
            <td class="wrap">{{ g.name }}</td>
            <td>{{ g.trackingGroup === 'top_reviews' ? 'Top reviews' : 'New release' }}</td>
            <td>{{ g.trackedSince.slice(0, 10) }}</td>
            <td>
              <span class="badge" :class="g.isActive ? 'up' : 'off'">
                {{ g.isActive ? 'Active' : 'Stopped' }}
              </span>
            </td>
            <td>{{ g.updatedBy }}</td>
            <td>
              <button v-if="auth.can('admin')" type="button" :disabled="busy" @click="toggle(g)">
                {{ g.isActive ? 'Stop' : 'Resume' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <Pager :meta="games.data.value!.meta" />
  </LoadState>
</template>
