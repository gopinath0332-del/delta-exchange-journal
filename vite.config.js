import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages deployment configuration
// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  // Set base path for GitHub Pages deployment
  // Change 'delta-exchange-journal' to your repository name
  base: '/delta-exchange-journal/',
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
