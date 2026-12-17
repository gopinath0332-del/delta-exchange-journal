<template>
  <div id="app">
    <div class="app-container">
      <header class="app-header">
        <div class="container header-content">
          <RouterLink to="/dashboard" class="logo" aria-label="Delta Journal home">
            <span class="logo-mark" aria-hidden="true">Δ</span>
            <span class="logo-text">Delta Journal</span>
          </RouterLink>

          <nav class="nav" :class="{ 'nav-open': isMenuOpen }" aria-label="Main">
            <RouterLink to="/dashboard" @click="isMenuOpen = false" :class="{ active: $route.path === '/dashboard' }">Overview</RouterLink>
            <RouterLink to="/analytics" @click="isMenuOpen = false" :class="{ active: $route.path === '/analytics' }">Analytics</RouterLink>
            <RouterLink to="/trades" @click="isMenuOpen = false" :class="{ active: $route.path === '/trades' }">Trades</RouterLink>
            <RouterLink to="/calendar" @click="isMenuOpen = false" :class="{ active: $route.path === '/calendar' }">Calendar</RouterLink>
          </nav>

          <div class="header-controls">
            <div class="segmented" role="group" aria-label="Account">
              <button
                :class="['profile-btn', 'live', { active: journal.profileMode === 'LIVE' }]"
                :aria-pressed="journal.profileMode === 'LIVE'"
                @click="setProfileMode('LIVE')"
              >
                <span class="dot" aria-hidden="true"></span>Live
              </button>
              <button
                :class="['profile-btn', 'paper', { active: journal.profileMode === 'PAPER' }]"
                :aria-pressed="journal.profileMode === 'PAPER'"
                @click="setProfileMode('PAPER')"
              >
                <span class="dot" aria-hidden="true"></span>Paper
              </button>
            </div>

            <div class="segmented" role="group" aria-label="Collection">
              <button
                :class="{ active: journal.activeCollection === TRADE_COLLECTION }"
                :aria-pressed="journal.activeCollection === TRADE_COLLECTION"
                @click="journal.setActiveCollection(TRADE_COLLECTION)"
              >
                Trades
              </button>
              <button
                :class="{ active: journal.activeCollection === OPTIONS_COLLECTION }"
                :aria-pressed="journal.activeCollection === OPTIONS_COLLECTION"
                @click="journal.setActiveCollection(OPTIONS_COLLECTION)"
              >
                Options
              </button>
            </div>

            <div class="segmented" role="group" aria-label="Display currency">
              <button
                v-for="code in ['USD', 'INR']"
                :key="code"
                :class="{ active: displayCurrency === code }"
                :aria-pressed="displayCurrency === code"
                :title="code === 'INR' ? `Show amounts in rupees at ₹${usdInrRate} per $1` : 'Show amounts in US dollars'"
                @click="setDisplayCurrency(code)"
              >
                {{ code === 'INR' ? '₹' : '$' }}
              </button>
            </div>
            <input
              v-if="displayCurrency === 'INR'"
              class="rate-input"
              type="number"
              min="1"
              step="0.01"
              :value="usdInrRate"
              aria-label="Rupees per US dollar"
              title="Rupees per US dollar"
              @change="setUsdInrRate($event.target.value); $event.target.value = usdInrRate"
            />

            <button
              @click="toggleTheme"
              class="icon-btn"
              :aria-label="isLightMode ? 'Switch to dark theme' : 'Switch to light theme'"
              :title="isLightMode ? 'Dark theme' : 'Light theme'"
            >
              <svg v-if="isLightMode" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
              </svg>
              <svg v-else viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            </button>

            <button class="icon-btn menu-toggle" @click="isMenuOpen = !isMenuOpen" :aria-expanded="isMenuOpen" aria-label="Menu">
              <span class="hamburger" :class="{ open: isMenuOpen }"></span>
            </button>
          </div>
          <div class="menu-overlay" v-if="isMenuOpen" @click="isMenuOpen = false"></div>
        </div>
      </header>

      <!-- Main Content -->
      <main class="app-main">
        <div v-if="isNavigating" class="route-loader" role="status" aria-label="Loading page">
          <div class="spinner"></div>
        </div>
        <div class="container">
          <!-- keyed on theme and currency: charts bake colours and tick labels into the canvas, so rebuild them on toggle -->
          <RouterView v-slot="{ Component }">
            <KeepAlive :max="4">
              <component
                :is="Component"
                :key="`${$route.path}-${isLightMode ? 'light' : 'dark'}-${displayCurrency}-${usdInrRate}`"
                :trades="journal.trades"
                :profileMode="journal.profileMode"
              />
            </KeepAlive>
          </RouterView>
        </div>
      </main>

    </div>
  </div>
</template>

<script>
import { ref, onMounted, onUnmounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { isNavigating } from './router';
import { useJournalStore } from './stores/journal';
import { TRADE_COLLECTION, OPTIONS_COLLECTION } from './firebase/constants';
import { displayCurrency, usdInrRate, setDisplayCurrency, setUsdInrRate } from './utils/formatters';

export default {
  name: 'App',
  setup() {
    const route = useRoute();
    const journal = useJournalStore();
    const isLightMode = ref(true);
    const isMenuOpen = ref(false);

    const setProfileMode = (mode) => {
      journal.setProfileMode(mode);
    };

    const toggleTheme = () => {
      isLightMode.value = !isLightMode.value;
      localStorage.setItem('theme', isLightMode.value ? 'light' : 'dark');
      document.documentElement.classList.toggle('light-theme', isLightMode.value);
    };

    onMounted(() => {
      // Initialize theme
      const savedTheme = localStorage.getItem('theme');
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;

      if (savedTheme === 'dark' || (!savedTheme && !prefersLight)) {
        isLightMode.value = false;
        document.documentElement.classList.remove('light-theme');
      } else {
        isLightMode.value = true;
        document.documentElement.classList.add('light-theme');
      }

      journal.startSubscription();
    });

    onUnmounted(() => {
      journal.stopSubscription();
    });

    onBeforeUnmount(() => {
      journal.saveScrollPosition(route.path, window.scrollY);
    });

    return {
      journal,
      setProfileMode,
      isLightMode,
      isMenuOpen,
      isNavigating,
      toggleTheme,
      TRADE_COLLECTION,
      OPTIONS_COLLECTION,
      displayCurrency,
      usdInrRate,
      setDisplayCurrency,
      setUsdInrRate,
    };
  },
};
</script>

<style>
#app,
.app-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 100;
  background: var(--color-bg-primary);
  border-bottom: 1px solid var(--color-border);
}

.header-content {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
  height: 52px;
}

.logo {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  color: var(--color-text-primary);
  text-decoration: none;
  font-weight: 600;
  font-size: var(--font-size-base);
  white-space: nowrap;
}

.logo-mark {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-sm);
  background: var(--color-text-primary);
  color: var(--color-bg-primary);
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 600;
}

.nav {
  display: flex;
  align-items: stretch;
  gap: var(--spacing-lg);
  height: 100%;
}

.nav a {
  display: flex;
  align-items: center;
  color: var(--color-text-tertiary);
  text-decoration: none;
  font-size: var(--font-size-sm);
  font-weight: 500;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: color var(--transition-fast);
}

.nav a:hover {
  color: var(--color-text-primary);
}

.nav a.active {
  color: var(--color-text-primary);
  border-bottom-color: var(--color-primary);
}

.header-controls {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-left: auto;
}

.rate-input {
  width: 64px;
  padding: 4px 6px;
  font-size: var(--font-size-xs);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
}

.profile-btn .dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--color-text-muted);
}

.profile-btn.live.active .dot {
  background: var(--color-profit);
}

.profile-btn.paper.active .dot {
  background: var(--color-warning);
}

.icon-btn {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.icon-btn:hover {
  background: var(--color-surface-hover);
  color: var(--color-text-primary);
}

.icon-btn svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.menu-toggle {
  display: none;
}

.hamburger,
.hamburger::before,
.hamburger::after {
  display: block;
  width: 14px;
  height: 1.5px;
  background: currentColor;
  transition: transform var(--transition-base), background-color var(--transition-base);
}

.hamburger {
  position: relative;
}

.hamburger::before,
.hamburger::after {
  content: '';
  position: absolute;
}

.hamburger::before { top: -5px; }
.hamburger::after { top: 5px; }
.hamburger.open { background: transparent; }
.hamburger.open::before { transform: translateY(5px) rotate(45deg); }
.hamburger.open::after { transform: translateY(-5px) rotate(-45deg); }

.app-main {
  flex: 1;
  padding: var(--spacing-lg) 0 var(--spacing-2xl);
}

.route-loader {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 90;
}

@media (max-width: 900px) {
  .menu-toggle {
    display: inline-grid;
  }

  .logo-text {
    display: none;
  }

  .nav {
    position: fixed;
    top: 0;
    right: -100%;
    width: 240px;
    height: 100vh;
    flex-direction: column;
    gap: 0;
    padding: 64px var(--spacing-lg) var(--spacing-lg);
    background: var(--color-bg-secondary);
    border-left: 1px solid var(--color-border);
    box-shadow: var(--shadow-xl);
    transition: right var(--transition-base);
    z-index: 105;
  }

  .nav-open {
    right: 0;
  }

  .nav a {
    height: 44px;
    border-bottom: 1px solid var(--color-border);
    margin: 0;
  }

  .nav a.active {
    border-bottom-color: var(--color-border);
    color: var(--color-primary);
  }

  .menu-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    z-index: 101;
  }

  .menu-toggle {
    position: relative;
    z-index: 110;
  }
}

@media (max-width: 520px) {
  .header-content {
    gap: var(--spacing-sm);
  }

  .segmented button {
    padding: 4px 7px;
    font-size: var(--font-size-xs);
  }
}
</style>
