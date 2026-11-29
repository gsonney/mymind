import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'
import { ensureRepo } from './tests/e2e/setup.js'

// Port libre et dépôt temporaire choisis une fois, puis hérités par les workers.
process.env.PW_PORT ??= String(20000 + Math.floor(Math.random() * 20000))
const repo = ensureRepo()
const port = process.env.PW_PORT
const executablePath =
  process.env.PW_CHROMIUM ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  globalSetup: './tests/e2e/setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'fr-FR',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: 'node ace serve --no-hmr',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { PORT: port, HOST: '127.0.0.1', MAPS_DIR: join(repo, 'maps') },
  },
})
