import { createRouter, createWebHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: "/",
      redirect: "/discovery",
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
  ],

  scrollBehavior() {
    return { top: 0 };
  },
});

router.afterEach((to) => {
  document.title = `${to.meta.title ?? "Dashboard"} | GamePulse`;
});

export default router;