import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    dedupe: ['mobx', '@jbrowse/mobx-state-tree', 'react', 'react-dom'],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
