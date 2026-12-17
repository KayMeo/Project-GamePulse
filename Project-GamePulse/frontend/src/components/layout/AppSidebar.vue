
<script setup lang="ts">
import { Activity, House, Compass, GitCompareArrows, ChartNoAxesCombined, Database } from "lucide-vue-next";
import { RouterLink } from "vue-router";
import { useCompareStore } from "../../stores/compare.store";

const compare = useCompareStore();

const navigation = [  
  {
    label: "Home",
    path: "/",
    icon: House,
  },
  {
    label: "Discovery",
    path: "/discovery",
    icon: Compass,
  },
  {
    label: "Compare",
    path: "/compare",
    icon: GitCompareArrows,
  },
  {
    label: "Analytics",
    path: "/analytics",
    icon: ChartNoAxesCombined,
  },
  {
    label: "Data Sources",
    path: "/data-sources",
    icon: Database,
  },
];
</script>

<template>
  <aside class="sidebar">
    <RouterLink to="/" class="brand">
      <Activity :size="26" />
      <span>GamePulse</span>
    </RouterLink>

    <nav class="navigation">
      <span class="nav-label">WORKSPACE</span>

      <RouterLink
        v-for="item in navigation"
        :key="item.path"
        :to="item.path"
        class="nav-item"
      >
        <component :is="item.icon" :size="19" />
        <span>{{ item.label }}</span>
        <span
          v-if="item.label === 'Compare' && compare.count > 0"
          class="compare-count"
        >
          {{ compare.count }}
        </span>
      </RouterLink>
    </nav>

    <div class="sidebar-footer">
      <span class="version-dot"></span>
      <span>GamePulse v0.1</span>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: var(--sidebar-width);
  display: flex;
  flex-direction: column;
  padding: 24px 16px;
  background: var(--color-bg);
  border-right: 1px solid var(--color-border);
  z-index: 20;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 12px;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: -0.8px;
}

.brand svg {
  color: var(--color-primary);
  flex-shrink: 0;
}

.navigation {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 48px;
}

.nav-label {
  padding: 0 12px 8px;
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1.5px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  font-weight: 500;
  transition:
    background var(--duration-fast),
    color var(--duration-fast);
}
.compare-count {
  margin-left: auto;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: var(--font-xs);
  font-weight: 600;
}

@media (max-width: 768px) {
  .compare-count {
    display: none;
  }
}

.nav-item:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.nav-item.router-link-active {
  background: var(--color-primary-soft);
  color: var(--color-primary-hover);
}

.sidebar-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding: 16px 12px 0;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: 12px;
}

.version-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
}

@media (max-width: 768px) {
  .sidebar {
    width: 64px;
    padding: 24px 8px;
  }

  .brand,
  .nav-item {
    justify-content: center;
    padding: 12px;
  }

  .brand span,
  .nav-item span,
  .nav-label,
  .sidebar-footer {
    display: none;
  }
}
</style>
