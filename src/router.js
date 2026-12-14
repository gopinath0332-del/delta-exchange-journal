import { ref } from 'vue';
import {
  createRouter,
  createWebHashHistory,
  isNavigationFailure,
  NavigationFailureType,
} from 'vue-router';

// True while a navigation waits on its lazy page chunk.
export const isNavigating = ref(false);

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
  isNavigating.value = true;
  return true;
});

router.afterEach((to, from, failure) => {
  // A cancelled navigation was replaced by a newer one that is still loading.
  if (!isNavigationFailure(failure, NavigationFailureType.cancelled)) {
    isNavigating.value = false;
  }
});

router.onError(() => {
  isNavigating.value = false;
});

export default router;
