<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from '../auth';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const username = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await auth.login(username.value, password.value);
    // Chỉ chuyển tới đường dẫn nội bộ.
    const next = String(route.query.next ?? '');
    await router.replace(next.startsWith('/') && !next.startsWith('//') ? next : '/');
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Sign in failed.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form class="card login" @submit.prevent="submit">
    <h1>GamePulse Admin</h1>
    <label>Username <input v-model="username" autocomplete="username" required /></label>
    <label>
      Password
      <input v-model="password" type="password" autocomplete="current-password" required />
    </label>
    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
    <button class="primary" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
  </form>
</template>
