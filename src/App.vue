<template>
  <div class="app-shell">
    <aside class="side" :class="{ 'settings-open': isMenuOpen }">
      <RouterLink to="/dashboard" class="logo" aria-label="Delta Journal home">
        <span class="logo-mark" aria-hidden="true">Δ</span>
        <span class="logo-text">Delta Journal</span>
      </RouterLink>

      <div class="segmented account" role="group" aria-label="Account">
        <button
          v-for="[mode, label] in [['LIVE', 'Live'], ['PAPER', 'Paper']]"
          :key="mode"
          type="button"
          :aria-pressed="journal.profileMode === mode"
          @click="journal.setProfileMode(mode)"
        >
          {{ label }}
        </button>
      </div>

      <button
        type="button"
        class="btn btn-icon btn-lg settings-toggle"
        :aria-expanded="isMenuOpen"
        aria-label="Collection, counter and display settings"
        @click="isMenuOpen = !isMenuOpen"
      >
        <AppIcon :name="isMenuOpen ? 'close' : 'filter'" />
      </button>

      <div class="segmented collection extra" role="group" aria-label="Collection">
        <button
          v-for="[collection, label] in [[TRADE_COLLECTION, 'Trades'], [OPTIONS_COLLECTION, 'Options']]"
          :key="collection"
          type="button"
          :aria-pressed="journal.activeCollection === collection"
          @click="journal.setActiveCollection(collection)"
        >
          {{ label }}
        </button>
      </div>

      <!-- On phones it leaves the settings while a strategy is picked, so the filter is never hidden -->
      <select
        v-if="journal.strategies.length > 1 || journal.strategy"
        v-model="journal.strategy"
        class="select strategy"
        :class="{ extra: !journal.strategy }"
        aria-label="Strategy"
      >
        <option value="">All strategies</option>
        <option v-for="name in journal.strategies" :key="name" :value="name">{{ name }}</option>
      </select>

      <nav class="nav" aria-label="Main">
        <RouterLink v-for="page in pages" :key="page.to" :to="page.to" @click="isMenuOpen = false">
          <AppIcon :name="page.icon" />{{ page.label }}
        </RouterLink>
      </nav>

      <TradeCounter
        class="extra"
        :totalTrades="journal.accountTrades.length"
        :profileMode="journal.profileMode"
        :disabled="journal.loading"
      />

      <div class="display extra">
        <div class="segmented" role="group" aria-label="Display currency">
          <button
            v-for="code in ['USD', 'INR']"
            :key="code"
            type="button"
            :aria-pressed="displayCurrency === code"
            :aria-label="code === 'INR' ? 'Rupees' : 'US dollars'"
            @click="setDisplayCurrency(code)"
          >
            {{ code === 'INR' ? '₹' : '$' }}
          </button>
        </div>
        <button
          type="button"
          class="btn btn-icon btn-lg"
          :aria-label="isLightMode ? 'Switch to dark theme' : 'Switch to light theme'"
          @click="toggleTheme"
        >
          <AppIcon :name="isLightMode ? 'moon' : 'sun'" />
        </button>
        <label v-if="displayCurrency === 'INR'" class="rate small">
          ₹ per $1
          <input
            class="input"
            type="number"
            min="1"
            step="0.01"
            :value="usdInrRate"
            @change="setUsdInrRate($event.target.value); $event.target.value = usdInrRate"
          />
        </label>
      </div>
    </aside>

    <main class="main">
      <div v-if="isNavigating" class="route-loader" role="status" aria-label="Loading page">
        <div class="spinner"></div>
      </div>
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
    </main>
  </div>
</template>

<script>
import { ref, onMounted, onUnmounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from './components/AppIcon.vue';
import TradeCounter from './components/TradeCounter.vue';
import { isNavigating } from './router';
import { useJournalStore } from './stores/journal';
import { TRADE_COLLECTION, OPTIONS_COLLECTION } from './firebase/constants';
import { displayCurrency, usdInrRate, setDisplayCurrency, setUsdInrRate } from './utils/formatters';

export default {
  name: 'App',
  components: { AppIcon, TradeCounter },
  setup() {
    const route = useRoute();
    const journal = useJournalStore();
    const isLightMode = ref(true);
    const isMenuOpen = ref(false);

    const pages = [
      { to: '/dashboard', label: 'Overview', icon: 'overview' },
      { to: '/analytics', label: 'Analytics', icon: 'analytics' },
      { to: '/trades', label: 'Trades', icon: 'trades' },
      { to: '/calendar', label: 'Calendar', icon: 'calendar' },
    ];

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
      pages,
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
.app-shell {
  display: flex;
  align-items: flex-start;
  min-height: 100vh;
}

.side {
  position: sticky;
  top: 0;
  z-index: 50;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  width: 224px;
  height: 100vh;
  padding: 24px 16px;
  overflow-y: auto;
  background: var(--color-side);
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: var(--spacing-sm);
  font-size: var(--font-size-lg);
  font-weight: 700;
  text-decoration: none;
}

.logo-mark {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.settings-toggle {
  display: none;
}

.strategy {
  flex: none;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: var(--spacing-sm) 0;
}

.nav a {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 44px;
  padding: 0 12px;
  border-radius: var(--radius-control);
  color: var(--color-text-muted);
  font-weight: 500;
  text-decoration: none;
}

.nav a:hover {
  color: var(--color-text-primary);
}

.nav a.router-link-active {
  background: var(--color-high);
  color: var(--color-text-primary);
  font-weight: 600;
}

.nav a.router-link-active .icon {
  color: var(--color-accent);
}

.display {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  padding-top: var(--spacing-xs);
}

.display .segmented {
  flex: 1;
}

.rate {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  width: 100%;
  white-space: nowrap;
}

.main {
  flex: 1;
  min-width: 0;
  max-width: 1500px;
  margin: 0 auto;
  padding: 28px 32px 40px;
}

.route-loader {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 90;
}

/* Phones and small tablets: the panel becomes a top bar, the links a bottom bar */
@media (max-width: 900px) {
  .app-shell {
    display: block;
  }

  .side {
    flex-flow: row wrap;
    align-items: center;
    width: auto;
    height: auto;
    max-height: calc(100dvh - 68px);
    padding: 10px 16px;
  }

  .logo {
    margin: 0;
  }

  .account {
    margin-left: auto;
  }

  .settings-toggle {
    display: inline-flex;
  }

  .side .extra {
    display: none;
  }

  .side.settings-open .extra {
    display: flex;
    flex: 1 1 100%;
  }

  .nav {
    position: fixed;
    inset: auto 0 0;
    z-index: 60;
    flex-direction: row;
    margin: 0;
    padding: 4px 8px calc(4px + env(safe-area-inset-bottom));
    background: var(--color-side);
    border-top: 1px solid var(--color-border);
  }

  .nav a {
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    height: 60px;
    padding: 0;
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .nav a.router-link-active {
    background: none;
  }

  .main {
    padding: 20px 16px calc(92px + env(safe-area-inset-bottom));
  }
}

@media (max-width: 400px) {
  .logo-text {
    display: none;
  }
}
</style>
