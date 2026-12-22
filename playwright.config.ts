import { defineConfig, devices } from '@playwright/test';

// `npm run test:e2e` builds the site and the visual fixtures first, then serves
// the site at / and in a folder, since an exported menu can be hosted in either.
export default defineConfig({
  testDir: 'tests/e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: true,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' } },
  webServer: [
    {
      command: 'npm run build && node .build/tools/fixtures.js && node scripts/serve.mjs dist 4310',
      url: 'http://localhost:4310/',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    { command: 'node scripts/serve.mjs .build/fixtures 4311', url: 'http://localhost:4311/index.json', reuseExistingServer: !process.env.CI },
    // The same build in a folder of a host, as at https://your-venue.com/my-menu/.
    { command: 'node scripts/serve.mjs dist 4312 /my-menu/', url: 'http://localhost:4312/my-menu/', reuseExistingServer: !process.env.CI },
  ],
  projects: [
    { name: 'guest', testMatch: /guest\.spec\.ts/, use: { ...devices['Pixel 7'], locale: 'en-US' } },
    { name: 'visual', testMatch: /visual\.spec\.ts/, use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'en-US' } },
    { name: 'build', testMatch: /build\.spec\.ts/ },
    { name: 'editor', testMatch: /editor\.spec\.ts/, use: { viewport: { width: 1360, height: 900 }, locale: 'en-US', acceptDownloads: true } },
  ],
});
