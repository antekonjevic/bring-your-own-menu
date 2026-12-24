import { readFileSync, writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

const SITE = 'http://localhost:4310';

async function importFile(page: Page, name: string, content: string | Buffer) {
  const path = test.info().outputPath(name);
  writeFileSync(path, content);
  const choosing = page.waitForEvent('filechooser');
  const start = page.getByRole('button', { name: /Import a file/ });
  if (!(await start.isVisible())) await page.getByText('Open…', { exact: true }).click();
  await start.click();
  await (await choosing).setFiles(path);
}
const dialog = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true }).click();

/** Exports the website and returns the menu.json in it. */
async function exportedMenu(page: Page) {
  await page.getByRole('button', { name: 'Export & QR' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export website' }).click();
  const path = test.info().outputPath('menu-site.zip');
  await (await downloading).saveAs(path);
  return JSON.parse(strFromU8(unzipSync(new Uint8Array(readFileSync(path)))['menu.json']!));
}

// "section;name;price / Jela;Ćevapčići;1.200,00 / Jela;Žganci;5" as Excel's plain CSV on Croatian Windows.
const WINDOWS_1250 = Buffer.concat([
  Buffer.from('section;name;price\r\nJela;'),
  Buffer.from([0xc6, 0x65, 0x76, 0x61, 0x70, 0xe8, 0x69, 0xe6, 0x69]),
  Buffer.from(';1.200,00\r\nJela;'),
  Buffer.from([0x8e, 0x67, 0x61, 0x6e, 0x63, 0x69]),
  Buffer.from(';5\r\n'),
]);

test('a plain Excel CSV is imported with the letters the owner chooses', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await importFile(page, 'jela.csv', WINDOWS_1250);
  const right = dialog(page).getByRole('listitem').filter({ hasText: 'Ćevapčići · Žganci' });
  await expect(dialog(page)).toContainText('Æevapèiæi');
  const letter = (await right.innerText())[0]!;
  await press(page, `${letter} is right`);
  await expect(dialog(page)).toContainText('2 items were imported');
  await press(page, 'OK');
  await page.getByRole('button', { name: 'Venue', exact: true }).click();
  await page.getByLabel('Venue name').pressSequentially('Konoba', { delay: 60 });
  const menu = await exportedMenu(page);
  expect(menu.sections[0].items).toMatchObject([{ name: 'Ćevapčići', prices: [{ amount: 1200 }] }, { name: 'Žganci' }]);
});

test('nothing is imported when no reading is right, or when the question is closed', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await importFile(page, 'jela.csv', WINDOWS_1250);
  await press(page, 'None is right');
  await expect(dialog(page)).toContainText('CSV UTF-8 (Comma delimited)');
  await press(page, 'OK');
  await importFile(page, 'jela.csv', WINDOWS_1250);
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Build your menu' })).toBeVisible();
});

test('items added after a menu never share an id with it, so it can be exported', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await importFile(page, 'one.csv', 'section,name,price\nDrinks,Cola,3\nDrinks,Cola 2,4\n');
  await press(page, 'OK');
  await importFile(page, 'two.tsv', 'section\tname\tprice\nDrinks\tCola\t3\nDrinks\tCola 2\t4\nCola\tDrinks\t5\n');
  await press(page, 'Add after');
  await press(page, 'OK');
  await page.getByRole('button', { name: 'Venue', exact: true }).click();
  await page.getByLabel('Venue name').pressSequentially('Bar', { delay: 100 });
  const menu = await exportedMenu(page);
  const ids = menu.sections.flatMap((s: { id: string; items: { id: string }[] }) => [s.id, ...s.items.map((i) => i.id)]);
  expect(ids).toHaveLength(8);
  expect(new Set(ids).size).toBe(8);
});

test('the result says what needs a check', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await importFile(page, 'wine.csv', 'section,name,description,price,price label\nWine,Plavac,Red,4,0.1 l\nWine,Plavac,Dark,26 kn,0.75 l\n');
  await expect(dialog(page)).toContainText('Imported, with notes');
  await expect(dialog(page)).toContainText('Row 3: "Plavac" has another description than in row 2');
  await expect(dialog(page)).toContainText('another currency');
});

test('a file with too many sections for the menu is not added', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  const rows = (n: number) => `section,name,price\n${Array.from({ length: n }, (_, i) => `Part ${i},Dish ${i},4`).join('\n')}\n`;
  await importFile(page, 'a.csv', rows(40));
  await press(page, 'OK');
  await importFile(page, 'b.csv', rows(21));
  await press(page, 'Add after');
  await expect(dialog(page)).toContainText('at most 60');
});

test('sections without items are not replaced without asking', async ({ page }) => {
  await page.goto(`${SITE}/edit/`);
  await importFile(page, 'menu.json', JSON.stringify({
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en'], defaultLanguage: 'en' },
    venue: { name: 'Bar' },
    sections: [{ id: 'wine', title: 'Wine', description: 'From our cellar', items: [] }],
  }));
  await expect(page.getByLabel('Venue name')).toHaveValue('Bar');
  await importFile(page, 'more.csv', 'section,name,price\nFood,Soup,5\n');
  await press(page, 'Add after');
  await press(page, 'OK');
  await expect(page.locator('.section-card')).toHaveCount(2);
});
