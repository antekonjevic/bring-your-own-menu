import { expect, test } from '@playwright/test';

const SITE = 'http://localhost:4310';

test('the welcome screen links to the editor, the setup guide and the demos', async ({ page }) => {
  await page.goto(`${SITE}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A free QR menu website for your bar or restaurant');
  await expect(page.getByRole('link', { name: 'Open the editor' })).toHaveAttribute('href', 'edit/');
  await expect(page.getByRole('link', { name: 'Read the setup guide' })).toHaveAttribute(
    'href',
    'https://github.com/antekonjevic/bring-your-own-menu/blob/main/docs/setup.md',
  );
  await expect(page.getByRole('link', { name: /The Copper Tap/ })).toHaveAttribute('href', 'demo/bar/');
  // The steps name the owner's path: nothing in it needs an account with this project or with GitHub.
  await expect(page.locator('.steps li')).toHaveText([/Build your menu/, /Export.*menu-site\.zip/, /Put it online.*web hosting/, /Print the QR code/]);
  await expect(page.locator('main')).not.toContainText(/GitHub Pages|fork/i);
  await page.getByRole('link', { name: 'Open the editor' }).click();
  await expect(page.getByRole('button', { name: 'Start from scratch' })).toBeVisible();
});

test('the menu is fully readable with JavaScript off', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${SITE}/demo/bar/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Copper Tap');
  await expect(page.getByRole('heading', { name: 'Bura Pale Ale' })).toBeVisible();
  await page.getByRole('link', { name: 'Bar snacks' }).click();
  await expect(page.getByRole('heading', { name: 'Spiced almonds' })).toBeInViewport();
  await context.close();
});

test('a first visit is sent to the browser language, and the switcher is respected', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'de-DE' });
  const page = await context.newPage();
  await page.goto(`${SITE}/demo/bar/`);
  await expect(page).toHaveURL(/\/demo\/bar\/de\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByRole('navigation', { name: 'Sprache' }).getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/demo\/bar\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();
});

test('a guest whose language the venue lacks stays on the default page', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR' });
  const page = await context.newPage();
  await page.goto(`${SITE}/demo/konoba/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hr');
  await context.close();
});

test('the sticky nav highlights the section being read', async ({ page }) => {
  await page.goto(`${SITE}/demo/bar/`);
  await page.getByRole('link', { name: 'Spirits' }).click();
  await expect(page.getByRole('link', { name: 'Spirits' })).toHaveAttribute('aria-current', 'location');
});

test('photos are lazy-loaded with their space reserved', async ({ page }) => {
  await page.goto(`${SITE}/demo/studio/`);
  const last = page.locator('.photo img').last();
  await expect(last).toHaveAttribute('loading', 'lazy');
  const box = await page.locator('.photo').last().boundingBox();
  expect(box!.height).toBeGreaterThan(100);
});

test('the same build works in a folder of a host', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });
  await page.goto('http://localhost:4312/my-menu/demo/konoba/');
  await page.evaluate(() => document.querySelectorAll('img').forEach((img) => (img.loading = 'eager')));
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.logo')).toBeVisible();
  expect(failed).toEqual([]);
  await page.goto('http://localhost:4312/my-menu/edit/');
  await expect(page.getByRole('heading', { name: 'Build your menu' })).toBeVisible();
});

test('the page sets no cookies and makes no third-party requests', async ({ page, context }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto(`${SITE}/demo/studio/`);
  await page.waitForLoadState('networkidle');
  expect([...hosts]).toEqual(['localhost:4310']);
  expect(await context.cookies()).toEqual([]);
});
