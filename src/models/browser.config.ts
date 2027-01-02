import { createHash } from 'node:crypto'
import { defineConfig } from '@playwright/test'

const port =
  40000 +
  (createHash('sha256')
    .update(import.meta.dirname)
    .digest()
    .readUInt16BE(0) %
    10000)
const baseURL = `http://localhost:${port}`
export default defineConfig({
  testDir: '.',
  testMatch: 'models.spec.ts',
  use: { baseURL },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    cwd: '../..',
    url: baseURL,
  },
})
