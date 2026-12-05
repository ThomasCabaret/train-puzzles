import { defineConfig } from '@playwright/test';

const port = 4174;
const baseURL = `http://127.0.0.1:${port}/train-puzzles/`;

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './artifacts/browser-tests',
  timeout: 90_000,
  workers: process.env.CI ? 1 : 2,
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'fr-FR',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'bureau', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'portrait', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ],
  webServer: {
    command: 'npm run build && node scripts/serve.mjs',
    env: { TRAIN_PUZZLES_PORT: String(port) },
    url: baseURL
  }
});
