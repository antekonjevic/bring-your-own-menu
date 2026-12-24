// What leaves the editor and what guests get: logos, the QR address, labels in
// every language, the language choice, and an export from a tab that is older
// than the site it was opened from.
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

const SITE = 'http://localhost:4310';
const NS = 'xmlns="http://www.w3.org/2000/svg"';

/** Types as a person does, key by key, with uneven pauses. */
async function type(page: Page, label: string, text: string) {
  const field = page.getByLabel(label, { exact: true });
  await field.click();
  await field.press('ControlOrMeta+a');
  await field.press('Backspace');
  const pauses = [60, 100, 140, 200];
  for (const [i, key] of [...text].entries()) await field.pressSequentially(key, { delay: pauses[i % 4]! });
}

/** Opens the editor with a small finished menu called Bar. */
async function startMenu(page: Page) {
  const menu = {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
    venue: { name: 'Bar' },
    sections: [{ id: 'wine', title: 'Wine', items: [{ id: 'plavac', name: 'Plavac', prices: [{ amount: 6 }] }] }],
  };
  await page.goto(`${SITE}/edit/`);
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(menu)) });
  await expect(page.getByLabel('Venue name')).toHaveValue('Bar');
}

const logoInput = (page: Page) => page.locator('.image-field input[type=file]').first();
const svgFile = (svg: string) => ({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });

async function exported(page: Page): Promise<{ path: string; files: Record<string, Uint8Array> }> {
  await page.getByRole('button', { name: 'Export & QR' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export website' }).click();
  const path = join(mkdtempSync(join(tmpdir(), 'byom-out-')), 'menu-site.zip');
  await (await downloading).saveAs(path);
  return { path, files: unzipSync(new Uint8Array(readFileSync(path))) };
}

test('a logo with a hidden script is refused with a reason; a logo with a long header exports and opens again', async ({ page }) => {
  await startMenu(page);
  await logoInput(page).setInputFiles(svgFile(`<svg ${NS} xmlns:x="http://www.w3.org/2000/svg"><x:script>alert(1)</x:script></svg>`));
  await expect(page.getByRole('dialog')).toContainText('This SVG contains a script, which is not allowed in a logo');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();

  const logo = `<!-- ${'made by a drawing program '.repeat(250)} -->\n<svg:svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><svg:rect width="40" height="20" fill="#8E1F2C"/></svg:svg>`;
  await logoInput(page).setInputFiles(svgFile(logo));
  await expect(page.locator('.image-field__size').first()).toBeVisible();
  const { path, files } = await exported(page);
  const name = Object.keys(files).find((f) => f.endsWith('.svg'))!;
  expect(strFromU8(files[name]!)).toBe(logo);

  const choosing = page.waitForEvent('filechooser');
  await page.getByText('Open…', { exact: true }).click();
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles(path);
  await page.getByRole('dialog').getByRole('button', { name: 'Replace draft' }).click();
  await expect(page.frameLocator('iframe[title^="Preview"]').locator('.menu h1 img')).toBeVisible();
});

test('nothing in an accepted logo runs when its file is opened directly', async ({ page }) => {
  await startMenu(page);
  const svg =
    `<?xml version="1.0"?><?xml-stylesheet href="data:text/css,x"?><!DOCTYPE svg [<!ATTLIST svg onload CDATA "document.title='ran'">]>` +
    `<svg ${NS} viewBox="0 0 9 9"><h:iframe xmlns:h="http://www.w3.org/1999/xhtml" srcdoc="x"/><rect id="ok" width="9" height="9"/><title>quiet</title></svg>`;
  await logoInput(page).setInputFiles(svgFile(svg));
  await expect(page.locator('.image-field__size').first()).toBeVisible();
  const { files } = await exported(page);
  const file = join(mkdtempSync(join(tmpdir(), 'byom-svg-')), 'logo.svg');
  const show = async (text: string | Uint8Array) => {
    writeFileSync(file, text);
    await page.goto(`file://${file}`);
    return page.title();
  };
  expect(await show(svg)).toBe('ran'); // what the check is there for
  expect(await show(files[Object.keys(files).find((f) => f.endsWith('.svg'))!]!)).toBe('quiet');
  await expect(page.locator('#ok')).toBeVisible();
});

test('an address that would not work in print is refused, and the final one is shown next to the code', async ({ page }) => {
  await startMenu(page);
  await page.getByRole('button', { name: 'Export & QR' }).click();
  const code = page.locator('.qr');
  await type(page, "Your menu's address", 'https://bar.hr/menu/index.html');
  await expect(page.getByRole('link', { name: 'https://bar.hr/menu/', exact: true })).toBeVisible();
  await expect(code).toHaveAttribute('alt', 'QR code for https://bar.hr/menu/');

  await type(page, "Your menu's address", 'bar.hr/menu.pdf');
  await expect(page.getByText('This address ends in a file name, “menu.pdf”')).toBeVisible();
  await expect(code).toHaveCount(0);
  await type(page, "Your menu's address", 'bar.hr/?lang=hr');
  await expect(page.getByText('Leave out everything from the “?” on')).toBeVisible();
  await expect(code).toHaveCount(0);
});

test('the editor says which labels stay in English', async ({ page }) => {
  await startMenu(page);
  await expect(page.getByText('Some words stay in English')).toHaveCount(0);
  await page.getByLabel('Add a language').selectOption('fr');
  await expect(page.getByText('Some words stay in English')).toHaveCount(0);
  await page.getByLabel('Add a language').selectOption('bs');
  await expect(page.locator('.notice').filter({ hasText: 'Some words stay in English' })).toContainText('Bosanski (bs): the allergen “Molluscs”');
  await type(page, 'Other language code', 'ja');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.notice').filter({ hasText: 'Some words stay in English' })).toContainText('日本語 (ja): your own texts');
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await expect(page.locator('.notice').filter({ hasText: 'Some words stay in English' })).toContainText('日本語 (ja)');
});

test('a photo the browser refuses to store is explained, and leaves the menu as it was', async ({ page }) => {
  // WebKit aborts the write in a private window, without any error to show.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, ...rest) {
      const request = put.call(this, value instanceof Blob ? 'x' : value, ...rest);
      if (value instanceof Blob) this.transaction.abort();
      return request;
    };
  });
  await startMenu(page);
  await logoInput(page).setInputFiles(svgFile(`<svg ${NS} viewBox="0 0 9 9"/>`));
  await expect(page.getByRole('dialog')).toContainText(/could not be saved.*private window/);
  await expect(page.getByRole('dialog')).not.toContainText('null');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText('No logo')).toBeVisible();
  expect(Object.keys((await exported(page)).files)).toContain('index.html');
});

// ── A photo is still being processed ─────────────────────────────────────

const photo = 'examples/studio/assets/items/tart.webp';
/** Reading an image takes until `finish()`, as a large photo does on a slow phone. */
async function slowImages(page: Page) {
  await page.addInitScript(() => {
    const read = window.createImageBitmap;
    const gate = new Promise<void>((open) => ((window as unknown as { finish: () => void }).finish = open));
    window.createImageBitmap = (async (file: Blob) => {
      await gate;
      return read(file);
    }) as typeof read;
  });
  await startMenu(page);
  return { finish: () => page.evaluate(() => (window as unknown as { finish: () => void }).finish()) };
}
const itemRow = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);
const openItem = (page: Page, id: string) => itemRow(page, id).locator('.item-row__head .disclosure').click();

test('the website is not exported without a photo that is still being processed', async ({ page }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await page.getByRole('button', { name: 'Export & QR' }).click();
  const button = page.getByRole('button', { name: 'Export website' });
  await expect(button).toBeDisabled();
  await expect(page.getByText('A photo is still being processed.')).toBeVisible();
  await images.finish();
  await expect(button).toBeEnabled();
  await expect(page.getByText('A photo is still being processed.')).toHaveCount(0);
});

test('a photo reaches its item when the item is closed, moved, or the panel changed while it is processed', async ({ page }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await expect(itemRow(page, 'plavac').getByRole('button', { name: 'Processing…' })).toBeVisible();
  await openItem(page, 'plavac');
  // Opened again, it still shows that a photo is on its way.
  await openItem(page, 'plavac');
  await expect(itemRow(page, 'plavac').getByRole('button', { name: 'Processing…' })).toBeDisabled();
  await openItem(page, 'plavac');
  // Another item takes the first place.
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByRole('button', { name: 'Move Plavac down' }).click();
  await page.getByRole('button', { name: 'Style', exact: true }).click();
  await images.finish();
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await expect(itemRow(page, 'plavac').locator('.item-row__thumb')).toBeVisible();
  await expect(page.locator('.item-row__thumb')).toHaveCount(1);
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await expect(itemRow(page, 'plavac').locator('.item-row__thumb')).toBeVisible();
});

test('a logo is added when the panel is changed while it is processed', async ({ page }) => {
  const images = await slowImages(page);
  await logoInput(page).setInputFiles(photo);
  await expect(page.getByRole('button', { name: 'Processing…' })).toBeVisible();
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await images.finish();
  await expect(page.frameLocator('iframe[title^="Preview"]').locator('.menu h1 img')).toBeVisible();
});

test('a photo for an item that was deleted meanwhile does not end up elsewhere', async ({ page }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await page.getByRole('button', { name: 'Add item' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await page.getByRole('button', { name: 'Delete Plavac' }).click();
  // The editor may ask first.
  const sure = page.getByRole('dialog').getByRole('button', { name: /Delete/ });
  if (await sure.isVisible().catch(() => false)) await sure.click();
  await expect(itemRow(page, 'plavac')).toHaveCount(0);
  await images.finish();
  await page.waitForTimeout(700);
  await expect(page.locator('.item-row__thumb')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a photo that cannot be used says which item it was for, after the item is closed', async ({ page }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
  await openItem(page, 'plavac');
  await images.finish();
  await expect(page.getByRole('dialog')).toContainText('The photo for “Plavac” was not added');
  await expect(page.getByRole('dialog')).toContainText('could not be read as an image');
});

test('the problem list and the field name the language', async ({ page }) => {
  await startMenu(page);
  await page.getByLabel('Add a language').selectOption('hr');
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').getByLabel(/^Name/).press('ControlOrMeta+a');
  await itemRow(page, 'plavac').getByLabel(/^Name/).press('Backspace');
  await expect(itemRow(page, 'plavac').locator('.field__error').first()).toHaveText('Is missing in English.');
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await expect(page.locator('.notice--error li')).toHaveText(['Section 1 “Wine” › item 1 › name: is missing in English.']);
});

// ── A new version goes online while the tab is open ──────────────────────

/** From here on, the server no longer has the export code. */
const removeExportCode = (page: Page) => page.route(/\/edit\/assets\/render[^/]*\.js/, (route) => route.fulfill({ status: 404, body: 'Not found' }));

test('a tab that has been open for a moment still exports after a new version went online', async ({ page }) => {
  const loaded = page.waitForResponse(/\/edit\/assets\/render[^/]*\.js/);
  await startMenu(page);
  await loaded;
  await removeExportCode(page);
  expect(Object.keys((await exported(page)).files)).toContain('index.html');
});

test('without the export code the editor offers a reload, and the draft is still there after it', async ({ page }) => {
  await removeExportCode(page);
  await startMenu(page);
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.getByRole('button', { name: 'Export website' }).click();
  await expect(page.getByRole('dialog')).toContainText('Your menu is saved in this browser.');
  await page.unroute(/\/edit\/assets\/render[^/]*\.js/);
  await page.getByRole('dialog').getByRole('button', { name: 'Reload the editor' }).click();
  await expect(page.getByLabel('Venue name')).toHaveValue('Bar');
  expect(Object.keys((await exported(page)).files)).toContain('index.html');
});

test('when the browser could not save the draft, it is offered as a file instead', async ({ page }) => {
  await removeExportCode(page);
  await startMenu(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('no', 'QuotaExceededError');
    };
  });
  await type(page, 'Venue name', 'Unsaved Bar');
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.getByRole('button', { name: 'Export website' }).click();
  await expect(page.getByRole('dialog')).toContainText('do not reload yet');
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Download my menu' }).click();
  const path = join(mkdtempSync(join(tmpdir(), 'byom-draft-')), 'menu-draft.zip');
  await (await downloading).saveAs(path);

  const fresh = await page.context().newPage();
  await page.close();
  await fresh.goto(`${SITE}/edit/`);
  const choosing = fresh.waitForEvent('filechooser');
  await fresh.getByText('Open…', { exact: true }).click();
  await fresh.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles(path);
  await fresh.getByRole('dialog').getByRole('button', { name: 'Replace draft' }).click();
  await expect(fresh.getByLabel('Venue name')).toHaveValue('Unsaved Bar');
});

// ── The page guests get ──────────────────────────────────────────────────

test('the chosen language stays chosen on a host that hides the referrer, without storing anything', async ({ browser }) => {
  const types: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };
  const server = createServer((req, res) => {
    let path = join('dist/demo/bar', new URL(req.url!, 'http://x').pathname);
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!existsSync(path)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'referrer-policy': 'no-referrer' }).end(readFileSync(path));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const context = await browser.newContext({ locale: 'de-DE' });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      for (const name of ['localStorage', 'sessionStorage', 'indexedDB'] as const) {
        Object.defineProperty(window, name, { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
      }
    });
    const root = `http://localhost:${(server.address() as AddressInfo).port}/`;
    await page.goto(root);
    await expect(page).toHaveURL(`${root}de/`);
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(root);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await page.getByRole('link', { name: 'English' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await context.cookies()).toEqual([]);
  } finally {
    await context.close();
    server.close();
  }
});

test('a price with a long size name stays on a small screen, and a page read from right to left lines up', async ({ page }) => {
  const size = 'large, for the whole family and two or three friends';
  const menu = {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en', 'ar'], defaultLanguage: 'en' },
    theme: { preset: 'paper', layout: 'rows' },
    venue: { name: 'Bar', info: { wifi: { network: 'bar', password: 'abc 123!' } } },
    sections: ['list', 'rows', 'cards'].map((layout) => ({
      id: layout, title: 'Food', layout, items: [{ id: `pizza-${layout}`, name: 'Pizza', prices: [{ label: size, amount: 12.5 }, { label: 'small', amount: 6 }] }],
    })),
  };
  await page.goto(`${SITE}/edit/`);
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(menu)) });
  const { files } = await exported(page);
  const types: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };
  await page.context().route('http://menu.test/**', (route) => {
    const path = new URL(route.request().url()).pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
    return files[path] ? route.fulfill({ contentType: types[extname(path)] ?? 'application/octet-stream', body: Buffer.from(files[path]) }) : route.fulfill({ status: 404 });
  });
  await page.setViewportSize({ width: 320, height: 700 });
  for (const lang of ['', 'ar/']) {
    await page.goto(`http://menu.test/${lang}`);
    await expect(page.locator('html')).toHaveAttribute('dir', lang ? 'rtl' : 'ltr');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    for (const amount of await page.locator('.price').all()) {
      const box = (await amount.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
  }
  const align = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).textAlign);
  for (const selector of ['.section__title', '.item__name', '.info__wifi']) expect(await align(selector), selector).toBe('right');
});

test('a photo still being processed reaches the tab that takes over, or that tab says it is missing', async ({ page, context }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await expect(itemRow(page, 'plavac').getByRole('button', { name: 'Processing…' })).toBeVisible();

  const second = await context.newPage();
  await second.goto(page.url());
  await second.getByRole('button', { name: 'Continue here' }).click();
  await expect(page.getByText('Your menu is open in another tab')).toBeVisible();
  await images.finish();
  await second.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(second, 'plavac');
  await expect(itemRow(second, 'plavac').locator('.image-field__thumb img')).toBeVisible();

  // Now one that takes too long to wait for.
  await page.reload();
  await page.getByRole('button', { name: 'Continue here' }).click();
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await second.getByRole('button', { name: 'Continue here' }).click();
  await expect(second.getByRole('dialog')).toContainText('A photo or logo is missing');
});

test('taking the menu back while the first tab still waits for a photo loses neither the photo nor the text', async ({ page, context }) => {
  const images = await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  const second = await context.newPage();
  await second.goto(page.url());
  await second.getByRole('button', { name: 'Continue here' }).click();
  await page.getByRole('button', { name: 'Continue here' }).click();
  await images.finish();
  await expect(second.getByText('Your menu is open in another tab')).toBeVisible();
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await expect(itemRow(page, 'plavac').locator('.item-row__thumb')).toBeVisible();
});

test('taking the menu back says so when the photo took too long', async ({ page, context }) => {
  await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  const second = await context.newPage();
  await second.goto(page.url());
  await second.getByRole('button', { name: 'Continue here' }).click();
  await page.getByRole('button', { name: 'Continue here' }).click();
  await expect(page.getByRole('dialog')).toContainText('A photo or logo is missing');
  await expect(second.getByText('Your menu is open in another tab')).toBeVisible();
});

test('a tab that loses the menu without being asked says that its photo was not added', async ({ page, context }) => {
  await context.addInitScript(() => delete (window as { BroadcastChannel?: unknown }).BroadcastChannel);
  await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  const second = await context.newPage();
  await second.goto(page.url());
  await second.getByRole('button', { name: 'Continue here' }).click();
  await expect(page.getByRole('dialog')).toContainText('A photo or logo was not added');
});

test('reloading while a photo is processed asks first', async ({ page }) => {
  await slowImages(page);
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  await itemRow(page, 'plavac').locator('input[type=file]').setInputFiles(photo);
  await expect(itemRow(page, 'plavac').getByRole('button', { name: 'Processing…' })).toBeVisible();
  const asked = page.waitForEvent('dialog');
  void page.reload().catch(() => {});
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
});

test('guests see the decimals of a price in a currency that rarely has them', async ({ page }) => {
  await startMenu(page);
  await page.getByLabel('Currency', { exact: true }).selectOption('RSD');
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await openItem(page, 'plavac');
  const price = itemRow(page, 'plavac').getByLabel('Price (RSD)');
  await price.fill('120,50');
  await price.blur();
  await expect(price).toHaveValue('120.50');
  const { files } = await exported(page);
  expect(strFromU8(files['index.html']!)).toContain('120.50');
});
