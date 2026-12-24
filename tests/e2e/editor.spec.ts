import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';

const SITE = 'http://localhost:4310';

interface Stored {
  doc: Record<string, unknown>;
  files: Record<string, number>;
}

/** The draft as the editor saved it in IndexedDB. */
function readDraft(page: Page): Promise<Stored> {
  return page.evaluate(
    () =>
      new Promise<Stored>((resolve, reject) => {
        const req = indexedDB.open('bring-your-own-menu');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(['draft', 'files']);
          const doc = tx.objectStore('draft').get('current');
          const keys = tx.objectStore('files').getAllKeys();
          const values = tx.objectStore('files').getAll();
          tx.oncomplete = () =>
            resolve({
              doc: doc.result.doc,
              files: Object.fromEntries(keys.result.map((k, i) => [String(k), (values.result[i] as Blob).size])),
            });
        };
      }),
  );
}

async function waitSaved(page: Page) {
  await page.waitForTimeout(600);
  await expect(page.locator('.save-state')).toHaveText('Saved in this browser');
}

/** Unpacks an exported website into a folder, as an owner (or their host) does before serving it. */
function unzipTo(zipPath: string, dir: string): string[] {
  const entries = unzipSync(new Uint8Array(readFileSync(zipPath)));
  for (const [path, bytes] of Object.entries(entries)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), bytes);
  }
  return Object.keys(entries).sort();
}

async function exportSite(page: Page, to: string): Promise<void> {
  await page.getByRole('button', { name: 'Export & QR' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export website' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('menu-site.zip');
  await download.saveAs(to);
}

test('round trip: edit, export, host anywhere, reopen gives back the same menu', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto(`${SITE}/edit/`);
  await page.getByRole('button', { name: /Konoba Mala/ }).click();
  await expect(page.getByLabel('Venue name')).toHaveValue('Konoba Mala');

  // Edit: rename the venue, add an item with two prices and a photo.
  await page.getByLabel('Venue name').fill('Konoba Mala & Sinovi');
  await page.getByRole('button', { name: 'Sections & items' }).click();
  await page.locator('[data-section="deserti"]').getByRole('button', { name: 'Add item' }).click();
  const item = page.locator('[data-section="deserti"] .item-row').last();
  await item.getByLabel('Name').fill('Fritule');
  await item.getByLabel('Price (EUR)').fill('4.5');
  await item.getByRole('button', { name: 'Add another size and price' }).click();
  await item.getByLabel('Size 2').fill('velika');
  await item.getByLabel('Price (EUR)').nth(1).fill('7');
  await item.locator('input[type=file]').setInputFiles('examples/studio/assets/items/tart.webp');
  await expect(item.locator('.image-field__size')).toBeVisible();
  await item.getByLabel('Eggs').check();

  // The owner knows where the menu will live: it goes into the pages and the QR code.
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.getByLabel("Your menu's address").fill('konoba-mala.example/menu');
  await waitSaved(page);
  const before = await readDraft(page);

  // Export: one zip, which is the finished website.
  const tmp = mkdtempSync(join(tmpdir(), 'byom-rt-'));
  const zipPath = join(tmp, 'menu-site.zip');
  await exportSite(page, zipPath);
  const status = page.getByRole('status').filter({ hasText: 'Now put it online' });
  await expect(status.getByRole('link', { name: 'How to put it online' })).toHaveAttribute(
    'href',
    'https://github.com/antekonjevic/bring-your-own-menu/blob/main/docs/hosting.md',
  );
  const exported = unzipTo(zipPath, join(tmp, 'site'));
  expect(exported).toEqual(expect.arrayContaining(['index.html', 'en/index.html', 'menu.json', 'assets/logo.svg']));
  expect(exported.filter((p) => /^static\/menu\.[0-9a-f]+\.(css|js)$/.test(p))).toHaveLength(2);
  // Nothing of the editor or of this project's site is in it.
  expect(exported.filter((p) => !/^(index\.html|[a-z]+\/index\.html|menu\.json|static\/|assets\/)/.test(p))).toEqual([]);

  // The same zip rendered from the command line is the same website, file for file.
  execFileSync(process.execPath, ['.build/tools/menu.js', zipPath, join(tmp, 'cli')]);
  const tree = (dir: string) =>
    (readdirSync(dir, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((p) => statSync(join(dir, p)).isFile())
      .map((p) => p.split('\\').join('/'))
      .sort();
  expect(tree(join(tmp, 'cli'))).toEqual(exported);
  for (const path of exported) {
    if (path.endsWith('.html')) continue; // compared in a browser below
    expect(readFileSync(join(tmp, 'cli', path)).equals(readFileSync(join(tmp, 'site', path))), path).toBe(true);
  }

  // Host it: any server that serves files will do, here in a folder of the host.
  const server = spawn(process.execPath, ['scripts/serve.mjs', join(tmp, 'site'), '4320', '/menu/'], { stdio: 'ignore' });
  const cli = spawn(process.execPath, ['scripts/serve.mjs', join(tmp, 'cli'), '4321', '/menu/'], { stdio: 'ignore' });
  try {
    for (const port of [4320, 4321]) {
      await expect.poll(() => fetch(`http://localhost:${port}/menu/`).then((r) => r.status).catch(() => 0)).toBe(200);
    }
    const context = await browser.newContext();
    const guest = await context.newPage();
    const failed: string[] = [];
    const errors: string[] = [];
    guest.on('response', (r) => void (r.status() >= 400 && failed.push(r.url())));
    guest.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
    await guest.goto('http://localhost:4320/menu/?lang=hr');
    await guest.evaluate(() => document.querySelectorAll('img').forEach((img) => (img.loading = 'eager')));
    await guest.waitForLoadState('networkidle');
    await expect(guest.locator('.logo')).toHaveAttribute('alt', 'Konoba Mala & Sinovi');
    await expect(guest.getByRole('heading', { name: 'Fritule' })).toBeVisible();
    await expect(guest.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://konoba-mala.example/menu/');
    // Its own Content Security Policy allows everything it loads, and every file is there.
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
    await guest.getByRole('link', { name: 'English' }).click();
    await expect(guest).toHaveURL('http://localhost:4320/menu/en/');
    await expect(guest.locator('html')).toHaveAttribute('lang', 'en');

    // The page the browser exported and the page Node rendered are the same document.
    const other = await context.newPage();
    const snapshot = (p: Page) =>
      p.evaluate(() => ({
        head: document.head.innerHTML,
        body: document.body.innerHTML.replace(/<!--[^]*?-->/g, ''),
      }));
    for (const path of ['?lang=hr', 'en/']) {
      await guest.goto(`http://localhost:4320/menu/${path}`);
      await other.goto(`http://localhost:4321/menu/${path}`);
      expect(await snapshot(guest), path).toEqual(await snapshot(other));
    }

    // A fresh browser, with no draft, opens the exported website in the editor again.
    const fresh = await context.newPage();
    await fresh.goto(`${SITE}/edit/`);
    const choosing = fresh.waitForEvent('filechooser');
    await fresh.getByRole('button', { name: /Import a file/ }).click();
    await (await choosing).setFiles(zipPath);
    await expect(fresh.getByLabel('Venue name')).toHaveValue('Konoba Mala & Sinovi');
    await waitSaved(fresh);
    const after = await readDraft(fresh);
    const strip = (d: Record<string, unknown>) => ({ ...d, exportedAt: undefined });
    expect(strip(after.doc)).toEqual(strip(before.doc));
    const used = (s: Stored) => Object.fromEntries(Object.entries(s.files).filter(([p]) => JSON.stringify(s.doc).includes(p)));
    expect(used(after)).toEqual(used(before));

    // The address came back with the menu, so the QR code is there without typing it again.
    await fresh.getByRole('button', { name: 'Export & QR' }).click();
    await expect(fresh.getByLabel("Your menu's address")).toHaveValue('https://konoba-mala.example/menu/');
    await expect(fresh.getByRole('img', { name: 'QR code for https://konoba-mala.example/menu/' })).toBeVisible();
    await context.close();
  } finally {
    server.kill();
    cli.kill();
  }
});

test('a menu.zip from an older version of the editor still opens', async ({ page }) => {
  const menu = JSON.parse(readFileSync('examples/konoba/menu.json', 'utf8'));
  const files: Record<string, Uint8Array> = { 'menu.json': strToU8(JSON.stringify(menu)) };
  for (const p of ['assets/logo.svg', ...readdirSync('examples/konoba/assets/items').map((f) => `assets/items/${f}`)]) {
    files[p] = new Uint8Array(readFileSync(join('examples/konoba', p)));
  }
  const tmp = mkdtempSync(join(tmpdir(), 'byom-old-'));
  writeFileSync(join(tmp, 'menu.zip'), zipSync(files));
  await page.goto(`${SITE}/edit/`);
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles(join(tmp, 'menu.zip'));
  await expect(page.getByLabel('Venue name')).toHaveValue('Konoba Mala');
  await expect(page.frameLocator('iframe[title^="Preview"]').locator('.menu h1 img')).toBeVisible();
});

test('a draft survives closing and reopening the browser', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await page.getByRole('button', { name: 'Start from scratch' }).click();
  await page.getByLabel('Venue name').fill('Persistent Pub');
  await waitSaved(page);
  await page.close();
  const again = await page.context().newPage();
  await again.goto(`${SITE}/edit/`);
  await expect(again.getByLabel('Venue name')).toHaveValue('Persistent Pub');
});

test('a large menu (100 items, 50 photos) stays responsive and exports under the limit', async ({ page }) => {
  test.setTimeout(120_000);
  const photos = readdirSync('examples/studio/assets/items').map((f) => readFileSync(join('examples/studio/assets/items', f)));
  const files: Record<string, Uint8Array> = {};
  const items = Array.from({ length: 100 }, (_, n) => {
    const item: Record<string, unknown> = { id: `item-${n + 1}x`, name: `Dish number ${n + 1}`, description: 'A long description of the dish, with several ingredients listed.', prices: [{ amount: 5 + n / 10 }], allergens: ['gluten', 'milk'] };
    if (n % 2 === 0) {
      const path = `assets/items/p${n}.webp`;
      files[path] = new Uint8Array(photos[n % photos.length]!);
      item.photo = path;
    }
    return item;
  });
  const menu = {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en', 'de'], defaultLanguage: 'en' },
    theme: { preset: 'fresh', layout: 'rows' },
    venue: { name: 'Big Kitchen' },
    sections: Array.from({ length: 5 }, (_, s) => ({ id: `s${s}`, title: `Section ${s + 1}`, items: items.slice(s * 20, s * 20 + 20) })),
  };
  const tmp = mkdtempSync(join(tmpdir(), 'byom-big-'));
  const zipPath = join(tmp, 'big.zip');
  writeFileSync(zipPath, zipSync({ 'menu.json': strToU8(JSON.stringify(menu)), ...files }));

  await page.goto(`${SITE}/edit/`);
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles(zipPath);
  await expect(page.getByLabel('Venue name')).toHaveValue('Big Kitchen');

  // Typing updates the preview quickly.
  const preview = page.frameLocator('iframe[title^="Preview"]');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Big Kitchen');
  const start = Date.now();
  await page.getByLabel('Venue name').fill('Big Kitchen Two');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Big Kitchen Two');
  expect(Date.now() - start).toBeLessThan(1500);

  const out = join(tmp, 'menu-site.zip');
  await exportSite(page, out);
  expect(statSync(out).size).toBeLessThan(20 * 1024 * 1024);
});

test('imports explain what is wrong instead of loading a broken menu', async ({ page }) => {
  const tmp = mkdtempSync(join(tmpdir(), 'byom-imp-'));
  writeFileSync(join(tmp, 'items.csv'), 'section,name,price\nFood,Soup,four\n');
  writeFileSync(join(tmp, 'broken.zip'), 'not a zip at all');
  writeFileSync(join(tmp, 'menu.json'), JSON.stringify({ schemaVersion: 1, settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' }, venue: { name: 'X' }, sections: [{ id: 'a', title: 'A', items: [{ id: 'b', name: 'B', prices: [{ amount: 'x' }] }] }] }));
  await page.goto(`${SITE}/edit/`);

  for (const [file, message] of [
    ['items.csv', 'the price "four" is not a number'],
    ['broken.zip', 'This file is not a zip file'],
    ['menu.json', 'amount: should be a number'],
  ] as const) {
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /Import a file/ }).click();
    await (await choosing).setFiles(join(tmp, file));
    await expect(page.getByRole('dialog')).toContainText(message);
    await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Build your menu' })).toBeVisible();
});

test('the preview renders the same markup and styles as the exported page', async ({ page, context }) => {
  const menu = JSON.parse(readFileSync('examples/konoba/menu.json', 'utf8'));
  const assets: Record<string, string> = {};
  for (const p of ['assets/logo.svg', ...readdirSync('examples/konoba/assets/items').map((f) => `assets/items/${f}`)]) {
    assets[p] = `${SITE}/demo/konoba/${p}`;
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${SITE}/edit/preview.html`);
  await page.evaluate(([m, a]) => window.postMessage({ type: 'render', menu: m, lang: 'hr', assets: a }, location.origin), [menu, assets] as const);
  await expect(page.locator('.menu h1 img')).toBeVisible();

  const deployed = await context.newPage();
  await deployed.setViewportSize({ width: 390, height: 844 });
  await deployed.goto(`${SITE}/demo/konoba/?lang=hr`);

  const normalise = (p: Page) =>
    p.locator('.menu').evaluate((el) =>
      el.outerHTML
        .replace(/<!--[^]*?-->/g, '')
        .replace(/(src)="[^"]*?(assets\/[^"]+)"/g, '$1="$2"')
        .replace(/href="(#lang-[a-z-]+|\.\.\/[a-z-]*\/?|\.\/|[a-z-]+\/)"/g, 'href="LANG"')
        .replace(/ fetchpriority="high"/g, ''),
    );
  expect(await normalise(page)).toEqual(await normalise(deployed));

  const styles = (p: Page) =>
    p.evaluate(() =>
      ['.head__title', '.section__title', '.item__name', '.item__desc', '.price', '.tag', '.nav a'].map((sel) => {
        const cs = getComputedStyle(document.querySelector(sel)!);
        return [sel, cs.fontFamily, cs.fontSize, cs.fontWeight, cs.color, cs.backgroundColor, cs.borderRadius].join(' | ');
      }),
    );
  expect(await styles(page)).toEqual(await styles(deployed));
});

test('the QR code is offered as SVG and PNG for a typed domain', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await page.getByRole('button', { name: 'Start from scratch' }).click();
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.getByLabel("Your menu's address").fill('menu.example.com');
  await expect(page.getByRole('img', { name: 'QR code for https://menu.example.com/' })).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SVG (for print)' }).click();
  expect((await downloading).suggestedFilename()).toBe('menu-qr.svg');
});

test('the owner types the address: no QR code before it, and it never points at this project', async ({ page }) => {
  // The editor cannot know where the owner will host the menu.
  await page.goto(`${SITE}/edit/`);
  await page.getByRole('button', { name: /The Copper Tap/ }).click();
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await expect(page.getByLabel("Your menu's address")).toHaveValue('');
  await expect(page.locator('.qr')).toHaveCount(0);
  await expect(page.getByText("Type your menu's address above to get its QR code.")).toBeVisible();

  await page.getByLabel("Your menu's address").fill('bar luna');
  await expect(page.getByText('A web address has no spaces.')).toBeVisible();
  await expect(page.getByLabel("Your menu's address")).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.qr')).toHaveCount(0);

  await page.getByLabel("Your menu's address").fill('https://Bar-Luna.example/menu/');
  await expect(page.getByText('A web address has no spaces.')).toHaveCount(0);
  // A valid address is not marked as an error (the CSS paints any aria-invalid red).
  await expect(page.getByLabel("Your menu's address")).not.toHaveAttribute('aria-invalid');
  await expect(page.getByRole('img', { name: 'QR code for https://bar-luna.example/menu/' })).toBeVisible();

  // Half-typed or cleared, the address leaves the menu again instead of blocking the export.
  await page.getByLabel("Your menu's address").fill('');
  await expect(page.locator('.qr')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export website' })).toBeEnabled();
});
