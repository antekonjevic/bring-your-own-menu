import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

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

function serve(dir: string, port: number): ChildProcess {
  return spawn(process.execPath, ['scripts/serve.mjs', dir, String(port)], { stdio: 'ignore' });
}

test('round trip: edit, export, build, reopen gives back the same menu', async ({ page, browser }) => {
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
  await waitSaved(page);
  const before = await readDraft(page);

  // Export.
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.locator('.panel').getByRole('button', { name: 'Export menu.zip' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export menu.zip' }).click();
  const download = await downloading;
  const tmp = mkdtempSync(join(tmpdir(), 'byom-rt-'));
  mkdirSync(join(tmp, 'menu'));
  await download.saveAs(join(tmp, 'menu', 'menu.zip'));

  // Build, as the workflow does.
  execFileSync(process.execPath, ['.build/tools/site.js'], {
    env: { ...process.env, BYOM_MENU_DIR: join(tmp, 'menu'), BYOM_OUT_DIR: join(tmp, 'site') },
  });
  const server = serve(join(tmp, 'site'), 4320);
  try {
    await expect.poll(() => fetch('http://localhost:4320/').then((r) => r.status).catch(() => 0)).toBe(200);
    // A fresh browser opens the published menu in the editor.
    const context = await browser.newContext();
    const fresh = await context.newPage();
    await fresh.goto('http://localhost:4320/edit/');
    await expect(fresh.getByLabel('Venue name')).toHaveValue('Konoba Mala & Sinovi');
    await waitSaved(fresh);
    const after = await readDraft(fresh);
    const strip = (d: Record<string, unknown>) => ({ ...d, exportedAt: undefined });
    expect(strip(after.doc)).toEqual(strip(before.doc));
    const used = (s: Stored) => Object.fromEntries(Object.entries(s.files).filter(([p]) => JSON.stringify(s.doc).includes(p)));
    expect(used(after)).toEqual(used(before));

    // On the owner's own site, the QR code holds this site's address without typing it,
    // and the export panel no longer sends the owner to the setup guide.
    await fresh.getByRole('button', { name: 'Export & QR' }).click();
    await expect(fresh.getByRole('img', { name: 'QR code for http://localhost:4320/' })).toBeVisible();
    await fresh.locator('.panel').getByRole('button', { name: 'Export menu.zip' }).click();
    const again = fresh.waitForEvent('download');
    await fresh.getByRole('dialog').getByRole('button', { name: 'Export menu.zip' }).click();
    await again;
    await expect(fresh.getByRole('link', { name: 'Follow the setup guide' })).toHaveCount(0);
    await expect(fresh.getByRole('status').filter({ hasText: 'Now publish it' })).toContainText('Run workflow');

    // And guests see it.
    await fresh.goto('http://localhost:4320/?lang=hr');
    await expect(fresh.locator('.logo')).toHaveAttribute('alt', 'Konoba Mala & Sinovi');
    await expect(fresh.getByRole('heading', { name: 'Fritule' })).toBeVisible();
    await context.close();
  } finally {
    server.kill();
  }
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

  await page.getByRole('button', { name: 'Export & QR' }).click();
  await page.locator('.panel').getByRole('button', { name: 'Export menu.zip' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export menu.zip' }).click();
  const out = join(tmp, 'menu.zip');
  await (await downloading).saveAs(out);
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

test('the preview renders the same markup and styles as the deployed page', async ({ page, context }) => {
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


test('on the project site, the owner types their address and gets links to their own fork', async ({ page }) => {
  // The project site publishes no menu, so the editor cannot know the owner's address.
  await page.goto(`${SITE}/edit/`);
  await page.getByRole('button', { name: /The Copper Tap/ }).click();
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await expect(page.locator('.qr')).toHaveCount(0);
  await expect(page.getByText("Type your menu's address above to get its QR code.")).toBeVisible();

  await page.getByLabel("Your menu's address").fill('bar luna');
  await expect(page.getByText('This is not a web address.')).toBeVisible();
  await expect(page.getByLabel("Your menu's address")).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.qr')).toHaveCount(0);

  await page.getByLabel("Your menu's address").fill('https://Bar-Luna-Owner.github.io/bar-luna/');
  await expect(page.getByText('This is not a web address.')).toHaveCount(0);
  // A valid address is not marked as an error (the CSS paints any aria-invalid red).
  await expect(page.getByLabel("Your menu's address")).not.toHaveAttribute('aria-invalid');
  await expect(page.getByRole('img', { name: 'QR code for https://bar-luna-owner.github.io/bar-luna/' })).toBeVisible();

  await page.locator('.panel').getByRole('button', { name: 'Export menu.zip' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export menu.zip' }).click();
  expect((await downloading).suggestedFilename()).toBe('menu.zip');

  const done = page.getByRole('status').filter({ hasText: 'Now publish it' });
  await expect(done.getByRole('link', { name: 'Follow the setup guide' })).toHaveAttribute(
    'href',
    'https://github.com/antekonjevic/bring-your-own-menu/blob/main/docs/setup.md',
  );
  await expect(done.getByRole('link', { name: 'Open the upload page' })).toHaveAttribute(
    'href',
    'https://github.com/bar-luna-owner/bar-luna/upload/main/menu',
  );
  await expect(done.getByRole('link', { name: 'Open the workflow' })).toHaveAttribute(
    'href',
    'https://github.com/bar-luna-owner/bar-luna/actions/workflows/deploy.yml',
  );
  await expect(done.getByRole('link', { name: 'https://bar-luna-owner.github.io/bar-luna/' })).toBeVisible();

  // A custom domain gives the QR code, but no repository to link to.
  await page.getByLabel("Your menu's address").fill('menu.your-venue.com');
  await expect(page.getByRole('img', { name: 'QR code for https://menu.your-venue.com/' })).toBeVisible();
  await expect(done.getByRole('link', { name: 'Open the upload page' })).toHaveCount(0);
  await expect(done).toContainText("Type your site's address");
});
