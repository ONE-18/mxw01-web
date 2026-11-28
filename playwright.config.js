import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: 'http://127.0.0.1:18081', browserName: 'chromium', screenshot: 'only-on-failure' },
});
