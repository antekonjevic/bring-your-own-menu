// Renders the visual-test matrix into .build/fixtures/: every layout × preset,
// plus each setting on one preset, plus edge cases.
// Run by the Playwright setup; not part of the site.

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { layoutIds, presetIds } from '../src/core/catalog';
import type { Menu } from '../src/core/schema';
import { validateMenu, formatProblems } from '../src/core/validate';
import { loadExamples } from './examples';
import { renderMenuSite } from '../src/site/render';
import { fontLoader, writeSite } from './render';

const ROOT = process.cwd();
const OUT = join(ROOT, '.build/fixtures');

const examples = await loadExamples(join(ROOT, 'examples'));
const studio = examples.find((e) => e.name === 'studio')!;
const konoba = examples.find((e) => e.name === 'konoba')!;

const clone = (m: Menu): Menu => JSON.parse(JSON.stringify(m)) as Menu;
function showcase(theme: Menu['theme']): Menu {
  const m = clone(studio.menu);
  for (const s of m.sections) delete s.layout;
  m.theme = theme;
  return m;
}

const cases: { name: string; menu: Menu; files: Map<string, Uint8Array> }[] = [];
for (const layout of layoutIds) {
  for (const preset of presetIds) cases.push({ name: `${layout}-${preset}`, menu: showcase({ preset, layout }), files: studio.files });
}
const settings: Record<string, Menu['theme']> = {
  'setting-corners-sharp': { preset: 'paper', layout: 'cards', corners: 'sharp' },
  'setting-corners-round': { preset: 'paper', layout: 'cards', corners: 'round' },
  'setting-currency-code': { preset: 'paper', layout: 'list', currencyDisplay: 'code' },
  'setting-currency-none': { preset: 'paper', layout: 'list', currencyDisplay: 'none' },
  'setting-missing-photo-none': { preset: 'paper', layout: 'rows', missingPhoto: 'none' },
  'setting-unavailable-hide': { preset: 'paper', layout: 'rows', unavailable: 'hide' },
  'setting-colors-fonts': {
    preset: 'paper',
    layout: 'rows',
    colors: { accent: '#1F4E8C', background: '#F3F1EA', surface: '#FFFFFF', text: '#20201E', muted: '#55544F' },
    fonts: { heading: 'caveat', body: 'lora' },
  },
};
for (const [name, theme] of Object.entries(settings)) cases.push({ name, menu: showcase(theme), files: studio.files });

const paused = clone(konoba.menu);
paused.settings.status = 'paused';
cases.push({ name: 'paused', menu: paused, files: konoba.files });

// The smallest menu: no logo, no photos, one section, translations missing.
cases.push({
  name: 'minimal',
  files: new Map(),
  menu: {
    schemaVersion: 1,
    settings: { currency: 'EUR', languages: ['en', 'de'], defaultLanguage: 'en' },
    venue: { name: 'Corner Café' },
    sections: [
      {
        id: 'coffee',
        title: 'Coffee',
        items: [
          { id: 'espresso', name: 'Espresso', prices: [{ amount: 1.8 }] },
          { id: 'flat-white', name: { en: 'Flat white' }, description: { en: 'Double shot, steamed milk' }, prices: [{ amount: 3.2 }], allergens: ['milk'] },
        ],
      },
    ],
  },
});

await rm(OUT, { recursive: true, force: true });
for (const c of cases) {
  const result = validateMenu(c.menu, new Set(c.files.keys()));
  if (!result.ok) throw new Error(`Fixture ${c.name} is invalid:\n${formatProblems(result.problems).join('\n')}`);
  const site = await renderMenuSite(result.menu, c.files, { loadFont: fontLoader(ROOT) });
  await writeSite(join(OUT, c.name), site.files);
}
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'index.json'), JSON.stringify(cases.map((c) => c.name)));
console.log(`Rendered ${cases.length} fixtures into .build/fixtures/`);
