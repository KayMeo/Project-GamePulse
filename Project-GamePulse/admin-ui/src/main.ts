import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { setUnauthenticatedHandler } from './api';
import { useAuth } from './auth';
import AuditPage from './pages/AuditPage.vue';
import LoginPage from './pages/LoginPage.vue';
import OverviewPage from './pages/OverviewPage.vue';
import PipelinePage from './pages/PipelinePage.vue';
import TrackedGamesPage from './pages/TrackedGamesPage.vue';
import './styles.css';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', component: LoginPage, meta: { public: true } },
    { path: '/', component: OverviewPage },
    { path: '/pipeline', component: PipelinePage },
    { path: '/games', component: TrackedGamesPage },
    { path: '/audit', component: AuditPage },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

const app = createApp(App).use(createPinia());
const auth = useAuth();

router.beforeEach(async (to) => {
  await auth.restore();
  if (!to.meta.public && !auth.user) return { path: '/login', query: { next: to.fullPath } };
  if (to.path === '/audit' && !auth.can('admin')) return '/';
  return true;
});

// Phiên hết hạn giữa chừng: quay về trang đăng nhập.
setUnauthenticatedHandler(() => {
  if (!auth.user) return;
  auth.user = null;
  void router.push({ path: '/login', query: { next: router.currentRoute.value.fullPath } });
});

app.use(router).mount('#app');
