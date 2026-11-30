import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from https://<user>.github.io/mythic-realms/,
  // so production builds need that subpath. The dev server stays at '/'.
  base: process.env.GITHUB_ACTIONS ? '/mythic-realms/' : '/',
  test: {
    // UI tests (.test.tsx) opt into a fake browser with a
    // `// @vitest-environment jsdom` comment; engine tests run in plain Node.
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    // npm run coverage: which engine lines and functions the tests and fuzzing reach.
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts'],
      exclude: ['src/engine/types.ts', 'src/engine/index.ts'],
      reporter: ['text', 'json-summary', 'json'],
      reportsDirectory: 'reports/coverage',
    },
  },
})
