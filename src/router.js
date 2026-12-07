import { createRouter, createWebHashHistory } from 'vue-router';

const routes = [
  { path: '/', redirect: '/dashboard' },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('./components/Dashboard.vue'),
  },
  {
    path: '/analytics',
    name: 'analytics',
    component: () => import('./components/Analytics.vue'),
  },
  {
    path: '/trades',
    name: 'trades',
    component: () => import('./components/AllTrades.vue'),
  },
  {
    path: '/calendar',
    name: 'calendar',
    component: () => import('./components/CalendarView.vue'),
  },
];

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash };
    const savedRoutePosition = sessionStorage.getItem(`scroll:${to.fullPath}`);
    if (savedRoutePosition) {
      return { top: Number(savedRoutePosition), behavior: 'auto' };
    }
    return { top: 0 };
  },
});

router.beforeEach((to, from) => {
  if (from.fullPath) {
    sessionStorage.setItem(`scroll:${from.fullPath}`, String(window.scrollY));
  }
  return true;
});

export default router;
