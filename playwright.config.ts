import { defineConfig, devices } from '@playwright/test';

const PORT = 5174;

/**
 * E2E: navegador real -> Vite (5174) -> API real (3101, no compose) -> Postgres real; autenticação por barramento
 * falso (3908). Suba o stack antes: `npm run e2e:up`. Specs: e2e/*.e2e.ts (nome diferente de *.test.* para o Vitest
 * não carregá-los).
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './e2e/global-setup.ts',
  // Os cenários compartilham o mesmo banco: um worker, em ordem, evita interferência entre fluxos.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/fake-barramento.mjs',
      url: 'http://localhost:3908/health',
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        VITE_DEV_API_TARGET: 'http://localhost:3101',
        VITE_DEV_AUTH_TARGET: 'http://localhost:3908',
        VITE_API_BASE: '',
        VITE_API_AUTH: '',
      },
    },
  ],
});
