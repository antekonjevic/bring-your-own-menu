// Typing prices and translations key by key, deleting items, and the editor's
// layout with long names and on small screens.
import { expect, type Locator, type Page, test } from '@playwright/test';

const SITE = 'http://localhost:4310';
const SPEEDS = [60, 100, 140, 200];

type Amount = number | undefined;
interface TestItem { id: string; name: unknown; description?: unknown; prices: { label?: unknown; amount: number }[]; [key: string]: unknown }

const item = (id: string, name: unknown, ...amounts: number[]): TestItem => ({ id, name, prices: amounts.map((amount) => ({ amount })) });
const menuOf = (items: TestItem[], settings: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en', ...settings },
  venue: { name: 'Test Bar' },
  sections: [{ id: 'food', title: 'Food', items }],
});

async function openMenu(page: Page, menu: object, tab = 'Sections & items') {
  await page.goto(`${SITE}/edit/`);
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import a file/ }).click();
  await (await choosing).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(menu)) });
  await expect(page.locator('.save-state')).toBeVisible();
  await page.locator('.tabs').getByRole('button', { name: tab }).click();
}

const row = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);
async function openItem(page: Page, id: string): Promise<Locator> {
  await row(page, id).locator('.disclosure').click();
  return row(page, id).getByLabel('Price (EUR)');
}

/** The amounts of every item, as saved in this browser. */
async function savedAmounts(page: Page): Promise<Amount[][]> {
  await page.waitForTimeout(600);
  await expect(page.locator('.save-state')).toHaveText('Saved in this browser');
  return page.evaluate(
    () =>
      new Promise<Amount[][]>((resolve, reject) => {
        const req = indexedDB.open('bring-your-own-menu');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('draft').objectStore('draft').get('current');
          get.onsuccess = () =>
            resolve(get.result.doc.sections.flatMap((s: { items: TestItem[] }) => s.items.map((i) => i.prices.map((p) => p.amount))));
        };
      }),
  );
}
const exportButton = (page: Page) => page.getByRole('button', { name: 'Export website' });
const goTo = (page: Page, tab: string) => page.locator('.tabs').getByRole('button', { name: tab }).click();

test.describe('prices', () => {
  for (const delay of SPEEDS) {
    test(`a price typed at ${delay} ms per key is stored as typed`, async ({ page }) => {
      await openMenu(page, menuOf([item('a', 'Soup')]));
      await row(page, 'a').locator('.disclosure').click();
      await row(page, 'a').getByRole('button', { name: 'Add a price' }).click();
      const price = row(page, 'a').getByLabel('Price (EUR)');
      for (const [typed, shown, amount] of [
        ['6.50', '6.50', 6.5],
        ['6,50', '6.50', 6.5],
        ['1.200', '1200.00', 1200],
        ['1.200,50', '1200.50', 1200.5],
        ['12', '12.00', 12],
      ] as const) {
        await price.press('ControlOrMeta+a');
        await price.press('Backspace');
        await price.pressSequentially(typed, { delay });
        await page.waitForTimeout(250);
        await expect(price).toHaveValue(typed);
        await price.blur();
        await expect(price).toHaveValue(shown);
        expect(await savedAmounts(page)).toEqual([[amount]]);
      }
    });

    test(`backspacing a price at ${delay} ms per key keeps the decimal point`, async ({ page }) => {
      await openMenu(page, menuOf([item('a', 'Soup', 6.5)]));
      const price = await openItem(page, 'a');
      await price.evaluate((el: HTMLInputElement) => (el.focus(), el.setSelectionRange(el.value.length, el.value.length)));
      for (const left of ['6.5', '6.']) {
        await price.press('Backspace');
        await page.waitForTimeout(delay + 200);
        await expect(price).toHaveValue(left);
      }
      await price.pressSequentially('75', { delay });
      await price.blur();
      await expect(price).toHaveValue('6.75');
      expect(await savedAmounts(page)).toEqual([[6.75]]);
    });
  }

  test('text that is not a price keeps no old amount, says so and blocks the export', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Soup', 6.5)]));
    const price = await openItem(page, 'a');
    for (const typed of ['6.50 €', '1.20,50', 'abc', '-5']) {
      await price.press('ControlOrMeta+a');
      await price.pressSequentially(typed, { delay: 100 });
      await price.blur();
      await expect(price).toHaveValue(typed);
      await expect(price).toHaveAttribute('aria-invalid', 'true');
      await expect(row(page, 'a').getByRole('alert')).toContainText('Write only the number');
      expect(await savedAmounts(page)).toEqual([[undefined]]);
    }
    await goTo(page, 'Export & QR');
    await expect(exportButton(page)).toBeDisabled();
    // Back on the item the price is still marked, and correcting it clears the way.
    await goTo(page, 'Sections & items');
    const again = await openItem(page, 'a');
    await expect(row(page, 'a').getByRole('alert')).toBeVisible();
    await again.press('ControlOrMeta+a');
    await again.pressSequentially('7.25', { delay: 100 });
    await expect(row(page, 'a').getByRole('alert')).toHaveCount(0);
    await goTo(page, 'Export & QR');
    await expect(exportButton(page)).toBeEnabled();
  });

  test('switching to another window while typing leaves the text alone', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Soup', 1)]));
    const price = await openItem(page, 'a');
    await price.press('ControlOrMeta+a');
    await price.pressSequentially('6.', { delay: 100 });
    // The browser sends blur when its window loses focus, while the field stays the active element.
    await price.evaluate((el) => el.dispatchEvent(new FocusEvent('blur')));
    await price.pressSequentially('50', { delay: 100 });
    await price.blur();
    expect(await savedAmounts(page)).toEqual([[6.5]]);
  });

  test('undo shows and stores the same amount', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Soup', 6.5)]));
    const price = await openItem(page, 'a');
    await price.press('ControlOrMeta+a');
    await price.pressSequentially('8.25', { delay: 100 });
    for (let n = 0; n < 4; n++) {
      await price.press('ControlOrMeta+z');
      await page.waitForTimeout(250);
    }
    await price.blur();
    const [[amount]] = (await savedAmounts(page)) as [[Amount]];
    expect(amount?.toFixed(2) ?? '').toBe(await price.inputValue());
    await price.focus();
    await price.press('ControlOrMeta+z');
    await price.blur();
    const [[after]] = (await savedAmounts(page)) as [[Amount]];
    expect(after?.toFixed(2) ?? '').toBe(await price.inputValue());
  });

  test('removing a price row above does not move text into the wrong field', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Wine', 1, 2, 3)]));
    const prices = await openItem(page, 'a');
    await prices.nth(1).press('ControlOrMeta+a');
    await prices.nth(1).pressSequentially('oops', { delay: 60 });
    await row(page, 'a').getByRole('button', { name: 'Remove price 1' }).click();
    await expect(prices).toHaveCount(2);
    await expect(prices.nth(0)).toHaveValue('oops');
    await expect(prices.nth(1)).toHaveValue('3.00');
    await row(page, 'a').getByRole('button', { name: 'Remove price 1' }).click();
    await expect(prices).toHaveValue('3.00');
    await expect(row(page, 'a').getByRole('alert')).toHaveCount(0);
    expect(await savedAmounts(page)).toEqual([[3]]);
  });

  test('reordering items and opening another menu show the right amounts', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Soup', 1), item('b', 'Salad', 2)]));
    const a = await openItem(page, 'a');
    const b = await openItem(page, 'b');
    await a.press('ControlOrMeta+a');
    await a.pressSequentially('x', { delay: 60 });
    await page.getByRole('button', { name: 'Move Soup down' }).click();
    await expect(a).toHaveValue('x');
    await expect(b).toHaveValue('2.00');
    expect(await savedAmounts(page)).toEqual([[2], [undefined]]);

    const choosing = page.waitForEvent('filechooser');
    await page.getByText('Open…').click();
    await page.getByRole('button', { name: /Import a file/ }).click();
    await (await choosing).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(menuOf([item('a', 'Soup', 9)]))) });
    await page.getByRole('button', { name: 'Replace draft' }).click();
    await goTo(page, 'Sections & items');
    await expect(await openItem(page, 'a')).toHaveValue('9.00');
  });

  test('currencies with no decimals, or three, are read and shown their own way', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Ramen', 1200)], { currency: 'JPY' }));
    await row(page, 'a').locator('.disclosure').click();
    await expect(row(page, 'a').getByLabel('Price (JPY)')).toHaveValue('1200');

    const other = await page.context().browser()!.newContext();
    const kwd = await other.newPage();
    await openMenu(kwd, menuOf([item('a', 'Tea', 0.75)], { currency: 'KWD' }));
    await row(kwd, 'a').locator('.disclosure').click();
    const price = row(kwd, 'a').getByLabel('Price (KWD)');
    await expect(price).toHaveValue('0.750');
    await price.press('ControlOrMeta+a');
    await price.pressSequentially('1.250', { delay: 100 });
    await price.blur();
    await expect(price).toHaveValue('1.250');
    expect(await savedAmounts(kwd)).toEqual([[1.25]]);
    // Could be 1.25 or 1250: refused rather than guessed.
    await price.press('ControlOrMeta+a');
    await price.pressSequentially('1,250', { delay: 100 });
    await price.blur();
    await expect(row(kwd, 'a').getByRole('alert')).toBeVisible();
    expect(await savedAmounts(kwd)).toEqual([[undefined]]);
    await other.close();
  });

  test('the preview never shows NaN while a price is empty or not a price', async ({ page }) => {
    await openMenu(page, menuOf([item('a', 'Soup', 6.5, 9)]));
    const preview = page.frameLocator('iframe[title^="Preview"]');
    await expect(preview.locator('.price')).toHaveCount(2);
    const price = (await openItem(page, 'a')).first();
    await price.press('ControlOrMeta+a');
    await price.press('Backspace');
    await expect(preview.locator('.price')).toHaveText(['€9.00']);
    await price.pressSequentially('abc', { delay: 100 });
    await page.waitForTimeout(400);
    await expect(preview.locator('.menu')).not.toContainText('NaN');
    await price.press('ControlOrMeta+a');
    await price.pressSequentially('7.5', { delay: 100 });
    await expect(preview.locator('.price')).toHaveText(['€7.50', '€9.00']);
  });
});

test.describe('translations', () => {
  const languages = { languages: ['en', 'fr', 'de'] };
  const hello = { en: 'Hello', de: 'Hallo' };

  for (const delay of SPEEDS) {
    test(`"Show only missing" keeps the row while typing at ${delay} ms per key`, async ({ page }) => {
      await openMenu(page, menuOf([item('a', hello, 1), item('b', { en: 'Bye' }, 2)], languages), 'Translations');
      await page.getByLabel('Show only missing').check();
      const fields = page.getByLabel('Name, Français');
      await expect(fields).toHaveCount(2);
      await fields.first().click();
      await page.keyboard.type('Bonjour', { delay });
      await expect(fields.first()).toBeFocused();
      await expect(fields.first()).toHaveValue('Bonjour');
      // Leaving the row completes it; the next one takes the focus.
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(fields).toHaveCount(1);
      await expect(fields).toBeFocused();
      await expect(fields).toHaveValue('');
      await page.getByLabel('Show only missing').uncheck();
      await expect(fields.first()).toHaveValue('Bonjour');
    });
  }

  test('a kept row goes when the language changes', async ({ page }) => {
    await openMenu(page, menuOf([item('a', hello, 1)], languages), 'Translations');
    await page.getByLabel('Show only missing').check();
    await page.getByLabel('Name, Français').pressSequentially('Bonjour', { delay: 60 });
    await page.getByLabel('Translate into').selectOption('de');
    await expect(page.getByLabel(/^Name, Deutsch/)).toHaveCount(0);
    await expect(page.getByText('Everything is translated into Deutsch.')).toBeVisible();
  });

  test('another menu opened from here is edited in its own default language', async ({ page }) => {
    await openMenu(page, menuOf([item('a', { en: 'Soup' }, 6)], { languages: ['en', 'de'] }), 'Translations');
    const choosing = page.waitForEvent('filechooser');
    await page.getByText('Open…', { exact: true }).click();
    await page.getByRole('button', { name: /Import a file/ }).click();
    const other = menuOf([item('a', { hr: 'Juha' }, 6)], { languages: ['hr', 'en'], defaultLanguage: 'hr' });
    await (await choosing).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
    await page.getByRole('dialog').getByRole('button', { name: 'Replace draft' }).click();
    await expect(page.locator('#edit-lang')).toHaveValue('hr');
  });

  test('emptying a text to retype it keeps its row', async ({ page }) => {
    await openMenu(page, menuOf([{ ...item('a', 'Soup', 1), description: 'Old' }], languages), 'Translations');
    const field = page.getByLabel('Soup: description, English');
    await field.press('ControlOrMeta+a');
    await field.press('Backspace');
    await field.pressSequentially('Hot', { delay: 100 });
    await expect(field).toHaveValue('Hot');
    await expect(field).toBeFocused();
  });

  test('a missing text names its language, when there is more than one', async ({ page }) => {
    await openMenu(page, menuOf([item('a', hello, 1)], languages));
    await row(page, 'a').locator('.disclosure').click();
    const name = row(page, 'a').getByLabel(/^Name/);
    await name.press('ControlOrMeta+a');
    await name.press('Backspace');
    await expect(row(page, 'a').getByRole('alert')).toHaveText('Is missing in English.');

    const other = await page.context().browser()!.newContext();
    const single = await other.newPage();
    await openMenu(single, menuOf([item('a', 'Hello', 1)]));
    await row(single, 'a').locator('.disclosure').click();
    await row(single, 'a').getByLabel('Name').press('ControlOrMeta+a');
    await row(single, 'a').getByLabel('Name').press('Backspace');
    await expect(row(single, 'a').getByRole('alert')).toHaveText('Is missing.');
    await other.close();
  });
});

test('deleting an item with content asks first; an empty one goes at once', async ({ page }) => {
  await openMenu(page, menuOf([item('a', 'Soup', 6.5)]));
  await page.getByRole('button', { name: 'Delete Soup' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Delete this item?');
  await expect(dialog).toContainText('“Soup” will be deleted.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, 'a')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Soup' }).click();
  await dialog.getByRole('button', { name: 'Delete item' }).click();
  await expect(row(page, 'a')).toHaveCount(0);

  // Allergens alone are content too.
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByLabel('Milk').check();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await expect(dialog).toContainText('“Untitled” will be deleted.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByLabel('Milk').uncheck();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await expect(page.locator('.item-row')).toHaveCount(0);
  await expect(dialog).toBeHidden();
});

test('the keyboard focus stays in place after moving and deleting', async ({ page }) => {
  await openMenu(page, menuOf([item('a', 'Soup', 6.5), item('b', 'Stew', 9, 12), item('c', 'Tea', 2)]));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Move Tea up').focus();
  await page.keyboard.press('Enter');
  await expect(button('Move Tea up')).toBeFocused();
  // Now first, so it can only go down.
  await page.keyboard.press('Enter');
  await expect(button('Move Tea down')).toBeFocused();

  await openItem(page, 'b');
  await button('Remove price 2').focus();
  await page.keyboard.press('Enter');
  await expect(button('Remove price 1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button('Add a price')).toBeFocused();

  await button('Delete Tea').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete item' }).press('Enter');
  await expect(row(page, 'a').locator('.disclosure')).toBeFocused();
});

// ── Layout ───────────────────────────────────────────────────────────────

const LONG = [
  'Grilled Adriatic squid with chard and potatoes',
  'Slow-cooked Dalmatian beef with home-made gnocchi, prunes, red wine and a little nutmeg on top',
  'W'.repeat(120),
];
const longMenu = () => {
  // The name of the last language is long too.
  const menu = menuOf(LONG.map((name, n) => ({ ...item(`long-${n}`, { en: name, 'pt-br': name }, 1234.5, 6.5), description: { en: name } })), { languages: ['en', 'pt-br'] });
  menu.sections[0]!.title = LONG[1]!;
  menu.venue.name = LONG[2]!;
  return menu;
};
const TABS = ['Venue', 'Sections & items', 'Translations', 'Style', 'Export & QR'];

for (const width of [1024, 1280, 1360, 1920]) {
  test(`long names stay clear of the preview at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openMenu(page, longMenu());
    for (let n = 0; n < LONG.length; n++) await row(page, `long-${n}`).locator('.disclosure').click();
    for (const tab of TABS) {
      await goTo(page, tab);
      const [right, left] = await page.evaluate(() => [
        Math.max(...[...document.querySelectorAll('.editor-pane .card, .editor-pane button, .editor-pane input, .editor-pane select')]
          .filter((el) => !el.closest('.table-wrap'))
          .map((el) => el.getBoundingClientRect().right)),
        document.querySelector('.preview-pane')!.getBoundingClientRect().left,
      ]);
      expect(right, tab).toBeLessThanOrEqual(left!);
    }
  });
}

for (const width of [320, 390, 768]) {
  test(`the editor fits a screen ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${SITE}/edit/`);
    const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await pageWidth(), 'start').toBeLessThanOrEqual(width);
    await openMenu(page, longMenu());
    for (let n = 0; n < LONG.length; n++) await row(page, `long-${n}`).locator('.disclosure').click();
    expect(await pageWidth(), 'open items').toBeLessThanOrEqual(width);
    const overlaps = await page.locator('.price-row').evaluateAll((rows) =>
      rows.flatMap((r) => {
        const boxes = [...r.querySelectorAll('input, .btn')].map((el) => el.getBoundingClientRect());
        return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
      }).length,
    );
    expect(overlaps, 'fields on top of each other').toBe(0);
    for (const tab of TABS) {
      await goTo(page, tab);
      expect(await pageWidth(), tab).toBeLessThanOrEqual(width);
      if (tab === 'Translations') {
        expect(await page.locator('.table-wrap').evaluate((el) => el.scrollWidth - el.clientWidth), 'table').toBeLessThanOrEqual(0);
      }
    }
    await page.getByText('Open…').click();
    const menu = (await page.locator('.dropdown__menu').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(width);
    await page.getByText('Open…').click();
    await goTo(page, 'Sections & items');
    await page.getByRole('button', { name: /^Delete W+$/ }).click();
    const dialog = (await page.getByRole('dialog').boundingBox())!;
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(width);
    expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}
