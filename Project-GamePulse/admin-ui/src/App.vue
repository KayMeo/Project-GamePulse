<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from './auth';

const auth = useAuth();
const router = useRouter();

const signOutError = ref('');

async function signOut() {
  signOutError.value = '';
  try {
    await auth.logout();
    await router.push('/login');
  } catch (caught) {
    // Phiên có thể vẫn còn hiệu lực: báo cho người dùng thay vì giả vờ đã thoát.
    signOutError.value = caught instanceof Error ? caught.message : 'Sign out failed.';
  }
}
</script>

<template>
  <header v-if="auth.user">
    <strong>GamePulse Admin</strong>
    <nav>
      <RouterLink to="/">Overview</RouterLink>
      <RouterLink to="/pipeline">Pipeline</RouterLink>
      <RouterLink to="/games">Tracked games</RouterLink>
      <RouterLink v-if="auth.can('admin')" to="/audit">Audit log</RouterLink>
    </nav>
    <span class="muted">{{ auth.user.username }} ({{ auth.user.role }})</span>
    <button type="button" @click="signOut">Sign out</button>
  </header>
  <main>
    <p v-if="signOutError" class="notice bad" role="alert">Sign out failed: {{ signOutError }}</p>
    <RouterView />
  </main>
</template>
