<script setup lang="ts">
import { RouterView, useRoute } from "vue-router";
import AppSidebar from "../components/layout/AppSidebar.vue";

const route = useRoute();
</script>

<template>
  <div class="app-shell">
    <AppSidebar />

    <div class="main-area">
      <header class="topbar">
        <span class="page-label">
          {{ route.meta.title ?? "GamePulse" }}
        </span>

        <div class="environment">
          <span class="status-dot"></span>
          Development
        </div>
      </header>

      <main class="page-content">
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component
              :is="Component"
              :key="route.path"
            />
          </Transition>
        </RouterView>
      </main>
    </div>
  </div>
</template>

<style scoped>
.main-area {
  margin-left: var(--sidebar-width);
  min-height: 100vh;
  min-width: 0;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  height: var(--header-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 32px;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
}

.page-label {
  font-size: var(--font-sm);
  font-weight: 500;
  color: var(--color-text-secondary);
}

.environment {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
}

.page-content {
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 32px;
}

@media (max-width: 768px) {
  .main-area {
    margin-left: 64px;
  }

  .topbar {
    padding: 0 16px;
  }

  .page-content {
    padding: 20px 16px;
  }
}
</style>
