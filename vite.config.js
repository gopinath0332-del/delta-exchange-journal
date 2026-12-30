import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  // GitHub Pages serves the app under the repository name, Vercel (sets VERCEL=1) at the root
  base: process.env.VERCEL ? '/' : '/delta-exchange-journal/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/chart.js/')
            || id.includes('/node_modules/vue-chartjs/')
            || id.includes('/node_modules/chartjs-plugin-datalabels/')
          ) {
            return 'charts';
          }
          if (
            id.includes('/node_modules/firebase/')
            || id.includes('/node_modules/@firebase/')
          ) {
            return 'firebase';
          }
          if (
            id.includes('/node_modules/vue/')
            || id.includes('/node_modules/@vue/')
            || id.includes('/node_modules/vue-router/')
            || id.includes('/node_modules/pinia/')
          ) {
            return 'framework';
          }
          return undefined;
        },
      },
    },
  },
})
