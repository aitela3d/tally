import { defineConfig } from '@playwright/test'

/** The real build in the Safari engine: a Mac window and an iPhone. */
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 5, timeout: 25_000, expect: { timeout: 4000 }, reporter: 'line', outputDir: 'test-results',
  use: { baseURL: 'http://localhost:5176/tally/', browserName: 'webkit', locale: 'ru-RU', timezoneId: 'Asia/Almaty', actionTimeout: 4000 },
  projects: [{ name: 'mac', use: { viewport: { width: 1280, height: 800 } } }, { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }],
  webServer: { command: 'npm run build && npx vite preview --bypass-lock --port 5176 --strictPort', url: 'http://localhost:5176/tally/', reuseExistingServer: false, timeout: 60_000 },
})
