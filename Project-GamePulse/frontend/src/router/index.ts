import { createRouter, createWebHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("../pages/HomePage.vue"),
      meta: { title: "Home" },
    },
    {
      path: "/discovery",
      name: "discovery",
      component: () => import("../pages/DiscoveryPage.vue"),
      meta: { title: "Discovery" },
    },
    {
      path: "/games/:id",
      name: "game-detail",
      component: () => import("../pages/GameDetailPage.vue"),
      meta: { title: "Game Details" },
    },
    {
      path: "/compare",
      name: "compare",
      component: () => import("../pages/ComparePage.vue"),
      meta: { title: "Compare" },
    },
    {
      path: "/analytics",
      name: "analytics",
      component: () => import("../pages/AnalyticsPage.vue"),
      meta: { title: "Analytics" },
    },
    {
      path: "/data-sources",
      name: "data-sources",
      component: () => import("../pages/DataSourcesPage.vue"),
      meta: { title: "Data Sources" },
    },
  ],

  scrollBehavior() {
    return { top: 0 };
  },
});

router.afterEach((to) => {
  document.title = `${to.meta.title ?? "Dashboard"} | GamePulse`;
});

export default router;