import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

export default defineConfig({
  // Relative, so the same build works on GitHub Pages (/flatspace/) and at a root URL.
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@fixtures': path('./fixtures/index.ts'), '@': path('./src') } },
  test: {
    environment: 'node',
    // Long random tests need more than the default 5 seconds on a busy computer.
    testTimeout: 30_000,
    include: ['{src,tests,fixtures}/**/*.test.{ts,tsx}'],
  },
})
