import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT || 4175)
const url = 'http://127.0.0.1:' + port
const hostedPort = port + 1
const hostedUrl = 'http://127.0.0.1:' + hostedPort
const devCommand = 'npm run dev -- --host 127.0.0.1 --strictPort --port '
const hostedTests = '**/hosted-*.spec.ts'
export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  workers: 2,
  expect: { timeout: 10_000 },
  use: {
    baseURL: url,
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  },
  projects: [
    { name: 'chromium', testIgnore: hostedTests, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'hosted-chromium',
      testMatch: hostedTests,
      use: { ...devices['Desktop Chrome'], baseURL: hostedUrl },
    },
  ],
  webServer: [
    {
      command: devCommand + port,
      url,
      env: { VITE_ENABLE_MOCK_API: 'true' },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: devCommand + hostedPort,
      url: hostedUrl,
      env: {
        VITE_ENABLE_MOCK_API: 'false',
        VITE_API_BASE_URL: '/mock-api',
        VITE_SUPABASE_URL: 'https://supabase.example.invalid',
        VITE_SUPABASE_ANON_KEY: 'test-public-key',
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
})
