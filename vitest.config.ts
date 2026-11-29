import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '~/': `${import.meta.dirname}/inertia/`,
      '#shared/': `${import.meta.dirname}/shared/`,
    },
  },
  test: {
    environment: 'jsdom',
    include: ['inertia/**/*.spec.ts', 'shared/**/*.spec.ts'],
  },
})
