import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from https://<user>.github.io/mythic-realms/,
  // so production builds need that subpath. The dev server stays at '/'.
  base: process.env.GITHUB_ACTIONS ? '/mythic-realms/' : '/',
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
})
