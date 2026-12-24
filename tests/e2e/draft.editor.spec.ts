// The draft in the browser: two tabs, closing in a hurry, full or blocked
// storage, and changing languages. Nothing the owner typed may get lost silently.

import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const EDIT = 'http://localhost:4310/edit/';
const ELSEWHERE = 'Your menu is open in another tab';

interface Stored {
  doc: { schemaVersion: number; venue: { name: unknown; tagline?: unknown }; settings: Record<string, unknown>; sections: { items: { photo?: string }[] }[] };
  files: string[];
}

function readDraft(page: Page): Promise<Stored | null> {
  return page.evaluate(
    () =>
      new Promise<Stored | null>((resolve, reject) => {
        const req = indexedDB.open('bring-your-own-menu', 1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(['draft', 'files']);
          const doc = tx.objectStore('draft').get('current');
          const keys = tx.objectStore('files').getAllKeys();
          tx.oncomplete = () => {
            req.result.close();
            resolve(doc.result ? { doc: doc.result.doc, files: keys.result.map(String).sort() } : null);
          };
        };
      }),
  );
}

/** Types like a person: one key at a time, at an uneven pace. */
async function type(field: Locator, text: string) {
  const delays = [60, 100, 140, 200];
  await field.click();
  await field.press('End');
  let n = 0;
  for (const key of text) await field.pressSequentially(key, { delay: delays[n++ % delays.length] });
}

const saved = (page: Page) => expect(page.locator('.save-state')).toHaveText('Saved in this browser');
const name = (page: Page) => page.getByLabel('Venue name');
const continueHere = (page: Page) => page.getByRole('button', { name: 'Continue here' });

async function scratch(page: Page) {
  await page.goto(EDIT);
  await page.getByRole('button', { name: 'Start from scratch' }).click();
  await expect(name(page)).toBeVisible();
}

/** Collects script errors, so a hidden crash fails the test. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test.describe('two tabs', () => {
  test('only one tab edits; the other continues with the latest text', async ({ page, context }) => {
    const errors = watchErrors(page);
    await scratch(page);
    await type(name(page), 'Alpha');
    const second = await context.newPage();
    errors.push(...watchErrors(second));
    await second.goto(EDIT);
    await expect(second.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
    await expect(second.getByText('Open…')).toHaveCount(0);

    // The last letters are typed just before the other tab takes over.
    await type(name(page), ' Bar');
    await continueHere(second).click();
    await expect(name(second)).toHaveValue('Alpha Bar');
    await expect(page.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
    await expect(name(page)).toHaveCount(0);

    await type(name(second), ' Two');
    await continueHere(page).click();
    await expect(name(page)).toHaveValue('Alpha Bar Two');
    await expect(second.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
    await saved(page);
    expect((await readDraft(page))!.doc.venue.name).toBe('Alpha Bar Two');
    expect(errors).toEqual([]);
  });

  test('every part of the editor lets go cleanly, and an open question is cancelled', async ({ page, context }) => {
    const errors = watchErrors(page);
    await page.goto(EDIT);
    await page.getByRole('button', { name: /Konoba Mala/ }).click();
    const second = await context.newPage();
    await second.goto(EDIT);
    for (const part of ['Venue', 'Sections & items', 'Translations', 'Style', 'Export & QR']) {
      await page.getByRole('navigation', { name: 'Editor sections' }).getByRole('button', { name: part, exact: true }).click();
      if (part === 'Style') {
        await page.getByText('Open…').click();
        await page.getByRole('button', { name: 'Start from scratch' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
      }
      await continueHere(second).click();
      await expect(page.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(name(second)).toHaveValue('Konoba Mala');
      await continueHere(page).click();
      await expect(second.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Editor sections' })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('replacing the draft in one tab does not break the other', async ({ page, context }) => {
    await page.goto(EDIT);
    await page.getByRole('button', { name: /Konoba Mala/ }).click();
    await saved(page);
    const second = await context.newPage();
    await second.goto(EDIT);
    await continueHere(second).click();
    await second.getByText('Open…').click();
    await second.getByRole('button', { name: 'Start from scratch' }).click();
    await second.getByRole('button', { name: 'Replace draft' }).click();
    await expect(name(second)).toHaveValue('');
    await expect(name(page)).toHaveCount(0);
    await continueHere(page).click();
    await expect(name(page)).toHaveValue('');
    const stored = (await readDraft(page))!;
    expect(stored.files).toEqual([]);
  });

  test('a reload, a closed tab and a crashed tab do not lock the owner out', async ({ page, context, browserName }) => {
    await scratch(page);
    await type(name(page), 'Solo');
    for (let n = 0; n < 3; n++) {
      await page.reload();
      await expect(name(page)).toHaveValue('Solo');
    }
    await page.close();
    const second = await context.newPage();
    await second.goto(EDIT);
    await expect(name(second)).toHaveValue('Solo');
    if (browserName !== 'chromium') return;
    const crashed = second.waitForEvent('crash');
    await second.goto('chrome://crash').catch(() => {});
    await crashed;
    const third = await context.newPage();
    await third.goto(EDIT);
    await expect(name(third)).toHaveValue('Solo');
  });

  test('a tab that does not answer is replaced, and its unsaved text is not lost silently', async ({ page, context }) => {
    // The first tab hears nothing from the others, and cannot save on its own yet.
    await page.addInitScript(() => {
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
      const real = window.setTimeout;
      window.setTimeout = ((fn: () => void, ms?: number, ...rest: unknown[]) => real(fn, ms === 400 ? 60_000 : ms, ...rest)) as typeof setTimeout;
    });
    await scratch(page);
    await type(name(page), 'Mine');
    const second = await context.newPage();
    await second.goto(EDIT);
    await continueHere(second).click();
    await expect(name(second)).toHaveValue('', { timeout: 10_000 });
    await type(name(second), 'Theirs');
    await saved(second);

    await expect(page.getByRole('heading', { name: 'Which version do you want to keep?' })).toBeVisible();
    await page.getByRole('button', { name: "Keep this tab's version" }).click();
    await expect(name(page)).toHaveValue('Mine', { timeout: 10_000 });
    await saved(page);
    expect((await readDraft(page))!.doc.venue.name).toBe('Mine');
    await expect(second.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
  });

  for (const [what, remove] of [
    ['Web Locks', ['locks']],
    ['Web Locks and BroadcastChannel', ['locks', 'channel']],
  ] as const) {
    test(`stays safe in a browser without ${what}`, async ({ context }) => {
      await context.addInitScript((list) => {
        if (list.includes('locks')) Object.defineProperty(navigator, 'locks', { value: undefined });
        if (list.includes('channel')) Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
      }, remove as readonly string[]);
      const page = await context.newPage();
      await scratch(page);
      await type(name(page), 'First');
      await saved(page);
      const second = await context.newPage();
      await second.goto(EDIT);
      if (what === 'Web Locks') {
        await continueHere(second).click();
        await expect(name(second)).toHaveValue('First');
        await expect(page.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
        return;
      }
      // Nothing can tell the tabs about each other: the older one is stopped when it saves.
      await expect(name(second)).toHaveValue('First');
      await type(name(second), ' B');
      await saved(second);
      await type(name(page), ' A');
      await expect(page.getByRole('heading', { name: 'Which version do you want to keep?' })).toBeVisible();
      expect((await readDraft(page))!.doc.venue.name).toBe('First B');
      await page.getByRole('button', { name: 'Use the saved version' }).click();
      await expect(name(page)).toHaveValue('First B');
    });
  }

  test('changes that cannot be saved still reach the other tab', async ({ page, context }) => {
    await scratch(page);
    await type(name(page), 'Full');
    await saved(page);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      };
    });
    await type(name(page), ' house');
    await expect(page.getByText('Your latest changes could not be saved in this browser')).toBeVisible();
    const second = await context.newPage();
    await second.goto(EDIT);
    await continueHere(second).click();
    await expect(name(second)).toHaveValue('Full house');
    await saved(second);
    await expect(page.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
  });

  test('a tab whose changes cannot be handed over keeps them, and both tabs say so', async ({ page, context }) => {
    await scratch(page);
    await type(name(page), 'Full');
    await saved(page);
    await page.evaluate(() => {
      const refuse = () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      };
      IDBObjectStore.prototype.put = refuse;
      Storage.prototype.setItem = refuse;
    });
    await type(name(page), ' house');
    const second = await context.newPage();
    await second.goto(EDIT);
    await continueHere(second).click();
    await expect(second.getByRole('dialog')).toContainText('The other tab has changes that could not be saved');
    await expect(page.getByRole('heading', { name: 'Which version do you want to keep?' })).toBeVisible();
  });

  test('coming back with the Back button continues with the latest draft', async ({ page, context }) => {
    await scratch(page);
    await type(name(page), 'Old');
    await saved(page);
    const persisted = (type: string) =>
      page.evaluate((t) => void window.dispatchEvent(new PageTransitionEvent(t, { persisted: true })), type);
    await persisted('pagehide');
    const second = await context.newPage();
    await second.goto(EDIT);
    await expect(name(second)).toHaveValue('Old');
    await type(name(second), 'er');
    await saved(second);
    await persisted('pageshow');
    await expect(page.getByRole('heading', { name: ELSEWHERE })).toBeVisible();
    await continueHere(page).click();
    await expect(name(page)).toHaveValue('Older');
    await persisted('pagehide');
    await persisted('pageshow');
    await expect(name(page)).toHaveValue('Older');
    await type(name(page), '!');
    await saved(page);
    expect((await readDraft(page))!.doc.venue.name).toBe('Older!');
  });
});

test.describe('saving', () => {
  test('text typed just before a reload or before closing is kept', async ({ page, context }) => {
    await scratch(page);
    await type(name(page), 'Quick');
    await page.reload();
    await expect(name(page)).toHaveValue('Quick');
    await type(name(page), ' Pub');
    await page.close({ runBeforeUnload: true });
    const again = await context.newPage();
    await again.goto(EDIT);
    await expect(name(again)).toHaveValue('Quick Pub');
    await saved(again);
    expect((await readDraft(again))!.doc.venue.name).toBe('Quick Pub');
    // Once saved, nothing asks before leaving.
    let asked = false;
    again.on('dialog', (d) => {
      asked = true;
      void d.accept();
    });
    await again.goto('about:blank');
    expect(asked).toBe(false);
  });

  test('a replacement that does not fit leaves the old draft and its photos alone', async ({ page }) => {
    await page.goto(EDIT);
    await page.getByRole('button', { name: /Konoba Mala/ }).click();
    await saved(page);
    const before = await readDraft(page);
    expect(before!.files.length).toBeGreaterThan(2);
    // The second photo of the next menu does not fit any more.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      let blobs = 0;
      IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
        if (value instanceof Blob && ++blobs === 2) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        return put.call(this, value, key);
      };
    });
    await page.getByText('Open…').click();
    await page.getByRole('button', { name: 'Example: studio' }).click();
    await page.getByRole('button', { name: 'Replace draft' }).click();
    await expect(page.getByRole('dialog')).toContainText('not enough room');
    await expect(page.getByRole('dialog')).toContainText('Your current draft was not changed');
    await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
    await expect(name(page)).toHaveValue('Konoba Mala');
    expect(await readDraft(page)).toEqual(before);
    await page.reload();
    await expect(name(page)).toHaveValue('Konoba Mala');
    await expect(page.locator('.image-field__thumb img')).toBeVisible();
  });

  test('really full storage is explained', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium lets a test set the limit');
    // Room for a small menu, but not for one with photos. Set before the first save: Chromium remembers the room left.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(EDIT).origin, quotaSize: 120_000 });
    await scratch(page);
    await type(name(page), 'Small');
    await saved(page);
    await page.getByText('Open…').click();
    await page.getByRole('button', { name: 'Example: studio' }).click();
    await page.getByRole('button', { name: 'Replace draft' }).click();
    await expect(page.getByRole('dialog')).toContainText('not enough room');
    await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
    await page.reload();
    await expect(name(page)).toHaveValue('Small');
  });

  test('blocked storage is explained, and the owner can still work', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      };
    });
    await page.goto(EDIT);
    await expect(page.getByText('This browser cannot keep your menu')).toBeVisible();
    await page.getByRole('button', { name: 'Start from scratch' }).click();
    await type(name(page), 'Ghost');
    await expect(page.locator('.save-state')).toHaveText('Not saved in this browser');
    await expect(page.getByText('This browser cannot keep your menu')).toBeVisible();
    await page.getByRole('button', { name: 'Sections & items' }).click();
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.locator('.item-row input[type=file]').setInputFiles('examples/studio/assets/items/tart.webp');
    await expect(page.locator('.image-field__size')).toBeVisible();
    // Leaving now would lose it, so the browser asks.
    const asking = page.waitForEvent('dialog');
    void page.reload().catch(() => {});
    const dialog = await asking;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
    expect(errors).toEqual([]);
  });

  test('photos added to two items at the same moment are both kept', async ({ page }) => {
    await scratch(page);
    await page.getByRole('button', { name: 'Sections & items' }).click();
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect(page.locator('.item-row input[type=file]')).toHaveCount(2);
    await page.evaluate(async () => {
      const inputs = [...document.querySelectorAll<HTMLInputElement>('.item-row input[type=file]')];
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      canvas.getContext('2d')!.fillRect(8, 8, 30, 30);
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
      for (const input of inputs) {
        const data = new DataTransfer();
        data.items.add(new File([blob], 'photo.png', { type: 'image/png' }));
        input.files = data.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await expect(page.locator('.item-row .image-field__thumb img')).toHaveCount(2);
    await saved(page);
    const stored = (await readDraft(page))!;
    const photos = stored.doc.sections[0]!.items.map((i) => i.photo!).sort();
    expect(new Set(photos).size).toBe(2);
    expect(stored.files).toEqual(photos);
    // A removed photo leaves the browser with the next save.
    await page.locator('.image-field').first().getByRole('button', { name: 'Remove' }).click();
    await expect.poll(async () => (await readDraft(page))!.files.length).toBe(1);
  });

  test('asks the browser to keep the draft, without waiting for the answer', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number };
      w.asked = 0;
      navigator.storage.persisted = () => Promise.resolve(false);
      navigator.storage.persist = () => {
        w.asked++;
        return new Promise(() => {});
      };
    });
    await page.goto(EDIT);
    await expect(page.getByRole('heading', { name: 'Build your menu' })).toBeVisible();
    const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
    expect(await asked()).toBe(0);
    await page.getByRole('button', { name: 'Start from scratch' }).click();
    await expect(name(page)).toBeVisible();
    await expect.poll(asked).toBe(1);
  });

  test('a saved draft goes through the format upgrade, and one from a newer editor is left alone', async ({ page }) => {
    await scratch(page);
    await type(name(page), 'Future');
    await saved(page);
    await page.goto('about:blank');
    await page.goto('http://localhost:4310/');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const req = indexedDB.open('bring-your-own-menu', 1);
          req.onsuccess = () => {
            const tx = req.result.transaction('draft', 'readwrite');
            const store = tx.objectStore('draft');
            const get = store.get('current');
            get.onsuccess = () => {
              get.result.doc.schemaVersion = 99;
              store.put(get.result, 'current');
            };
            tx.oncomplete = () => {
              req.result.close();
              resolve();
            };
          };
        }),
    );
    await page.goto(EDIT);
    await expect(page.getByText(/made with a newer version/)).toBeVisible();
    await page.getByRole('button', { name: 'Start from scratch' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    const stored = (await readDraft(page))!;
    expect(stored.doc.schemaVersion).toBe(99);
    expect(stored.doc.venue.name).toBe('Future');
  });
});

test('duplicate ids from an old CSV import are repaired, in a saved draft and in a file', async ({ page }) => {
  const item = (id: string, name: string) => ({ id, name, prices: [{ amount: 3 }] });
  const menu = {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
    venue: { name: 'Twice', info: {} },
    sections: [
      { id: 'drinks', title: 'Drinks', items: [item('cola', 'Cola'), item('cola-2', 'Cola big')] },
      { id: 'drinks-2', title: 'More', items: [{ ...item('cola-2', 'Cola new'), photo: 'assets/items/x.webp' }] },
    ],
  };
  // Saved the way older versions of the editor did it, without a stamp.
  await page.goto('http://localhost:4310/');
  await page.evaluate(
    (doc) =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('bring-your-own-menu', 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('draft');
          req.result.createObjectStore('files');
        };
        req.onsuccess = () => {
          const tx = req.result.transaction(['draft', 'files'], 'readwrite');
          tx.objectStore('draft').put({ doc, savedAt: 1 }, 'current');
          tx.objectStore('files').put(new Blob(['x'], { type: 'image/webp' }), 'assets/items/x.webp');
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
        };
      }),
    menu,
  );
  await page.goto(EDIT);
  await expect(name(page)).toHaveValue('Twice');
  const ids = async () => (await readDraft(page))!.doc.sections.flatMap((s) => (s.items as unknown as { id: string; name: string; photo?: string }[]).map((i) => [i.id, i.name, i.photo ?? '']));
  const repaired = [['cola', 'Cola', ''], ['cola-2', 'Cola big', '']];
  await expect.poll(ids).toEqual([...repaired, ['cola-2-2', 'Cola new', 'assets/items/x.webp']]);
  expect((await readDraft(page))!.files).toEqual(['assets/items/x.webp']);
  await page.getByRole('button', { name: 'Export & QR' }).click();
  await expect(page.getByRole('button', { name: 'Export website' })).toBeEnabled();

  const photo = new Uint8Array(readFileSync('examples/studio/assets/items/tart.webp'));
  const open = async (file: string, bytes: Uint8Array) => {
    await page.getByText('Open…').click();
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /Import a file/ }).click();
    await (await choosing).setFiles({ name: file, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
    await page.getByRole('button', { name: 'Replace draft' }).click();
  };
  const json = strToU8(JSON.stringify(menu));
  await open('menu.json', json);
  await expect(page.getByRole('dialog')).toContainText('Imported, with notes');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expect.poll(ids).toEqual([...repaired, ['cola-2-2', 'Cola new', '']]);
  await open('menu-site.zip', zipSync({ 'menu.json': json, 'assets/items/x.webp': photo }));
  await expect.poll(ids).toEqual([...repaired, ['cola-2-2', 'Cola new', 'assets/items/x.webp']]);
});

test.describe('changing the default language', () => {
  const makeDefault = (page: Page, code: string) => page.locator(`input[name=default-lang][value=${code}]`).click();

  test('keeps the text of the old language, and editing follows', async ({ page }) => {
    await scratch(page);
    await type(name(page), 'Harbour');
    await type(page.getByLabel('Tagline'), 'Fish');
    await page.getByLabel('Add a language').selectOption('hr');
    await makeDefault(page, 'hr');
    await expect(page.getByLabel('Editing', { exact: true })).toHaveValue('hr');
    await expect(page.getByLabel('Tagline')).toHaveValue('');
    await expect(page.getByText(/2 texts have no Hrvatski version yet/)).toBeVisible();
    await type(page.getByLabel('Tagline'), 'Riba');
    await type(name(page), 'Luka');
    await saved(page);
    expect((await readDraft(page))!.doc.venue).toMatchObject({
      name: { en: 'Harbour', hr: 'Luka' },
      tagline: { en: 'Fish', hr: 'Riba' },
    });
    // Back again: both are still where they belong.
    await makeDefault(page, 'en');
    await expect(page.getByLabel('Editing', { exact: true })).toHaveValue('en');
    await expect(page.getByLabel('Tagline')).toHaveValue('Fish');
  });

  test('removing a language asks first when that deletes text', async ({ page }) => {
    await scratch(page);
    await type(name(page), 'Harbour');
    await page.getByLabel('Add a language').selectOption('hr');
    await page.getByLabel('Add a language').selectOption('de');
    // Nothing is written in German, so there is nothing to ask.
    await page.getByRole('button', { name: 'Remove Deutsch' }).click();
    await expect(page.locator('.lang-list li')).toHaveCount(2);
    await makeDefault(page, 'hr');
    await page.getByRole('button', { name: 'Remove English' }).click();
    await expect(page.getByRole('dialog')).toContainText('1 text in English will be deleted');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await saved(page);
    expect((await readDraft(page))!.doc.venue.name).toEqual({ en: 'Harbour' });
    await page.getByRole('button', { name: 'Remove English' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove English' }).click();
    await expect(page.locator('.lang-list li')).toHaveCount(1);
    await expect(name(page)).toHaveValue('');
    await type(name(page), 'Luka');
    await saved(page);
    expect((await readDraft(page))!.doc.venue.name).toBe('Luka');
  });
});
