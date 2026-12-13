// Visual snapshots: every layout × preset, each setting on one preset, and
// edge cases. Baselines are per platform; refresh them with
// `npx playwright test --project visual --update-snapshots` after a deliberate change.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const fixtures = JSON.parse(readFileSync('.build/fixtures/index.json', 'utf8')) as string[];

for (const name of fixtures) {
  test(name, async ({ page }) => {
    await page.goto(`http://localhost:4311/${name}/`);
    await page.evaluate(async () => {
      document.querySelectorAll('img').forEach((img) => (img.loading = 'eager'));
      await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r)))));
      await document.fonts.ready;
    });
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}
