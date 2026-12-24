# Extending: presets, layouts, fonts, languages

For developers. Everything here is added as **new files**: there is no central list to edit, so your own copy of the editor can carry its own preset or layout and still merge upstream changes without conflicts. Folders are discovered with `import.meta.glob` at build time.

## How the pieces fit

```
src/core/       no DOM, no Vue: schema (Zod), migration, theme → CSS variables, zip reading and writing, formatting
src/menu/       the menu's components: Menu.vue, parts/, view.ts (menu + language → what to print), base.css
src/site/       render.ts: menu → website, as a map of paths to bytes; runs in the browser and in Node
src/layouts/    one folder per layout
src/presets/    one JSON file per preset
src/fonts/      woff2 files (Latin + Latin Extended) and manifest.json
src/i18n/       one JSON file of app labels per language
src/icons/      allergen, tag and interface icons (24×24, stroke)
src/guest/      the one small script guests download
src/editor/     the editor app (/edit/), its live preview (preview.html) and the export
build/          Node only: site.ts builds the project's site, menu.ts is `npm run render`, fixtures.ts the visual tests
```

The export renders `Menu.vue` to static HTML in the owner's browser (and Node does the same for the demos); the editor mounts the same component in its preview frame. Keep `src/site`, `src/menu` and `src/layouts` free of Node and DOM APIs, so both can run them. Theme values are written to a generated stylesheet as CSS variables (`--c-accent`, `--font-heading`, `--radius`, …), never inline styles, so the page's Content Security Policy can forbid inline styles. Do not use `:style` bindings in `src/menu` or `src/layouts`.

## Add a preset

Add `src/presets/<name>.json`:

```json
{
  "label": "Sand",
  "description": "Warm beige, olive accent",
  "order": 5,
  "scheme": "light",
  "colors": { "accent": "#5E6B2E", "background": "#F4EEE2", "surface": "#FBF8F1", "text": "#26231D", "muted": "#5F584C" },
  "fonts": { "heading": "lora", "body": "source-sans" },
  "corners": "soft"
}
```

It appears in the schema's enum, the editor's gallery and the visual test matrix automatically. `npm test` checks every preset for WCAG AA contrast (4.5:1 for text and muted text on background and surface, 3:1 for the accent).

## Add a layout

Add a folder `src/layouts/<name>/` with three files:

- `meta.json`: `{ "label": "Grid", "description": "…", "order": 4, "photos": true }`
- `<Name>.vue`: receives `section: SectionView` and `view: MenuView` props and renders `<ul class="items items--<name>">`. Reuse the parts in `src/menu/parts/` (`ItemPrices`, `ItemMarks`, `ItemPhoto`).
- `layout.css`: styles scoped under `.items--<name>`. Only layouts a menu uses are included in its stylesheet.

## Add a font

1. Add `<id>-latin.woff2` and `<id>-latin-ext.woff2` to `src/fonts/`, and its licence to `src/fonts/licenses/`. Only open-licensed fonts: they are copied into every exported website. Variable fonts from Fontsource (`@fontsource-variable/<name>`, files `*-latin-wght-normal.woff2` and `*-latin-ext-wght-normal.woff2`) are a convenient source.
2. Add an entry to `src/fonts/manifest.json` with its label, CSS family name, weight range, fallback stack and `roles` (`heading`, `body` or both).

## Add a label language

Copy `src/i18n/en.json` to `src/i18n/<code>.json` and translate the values. Guests whose menu uses that language get the translated nav, legend, allergen names and paused screen. Menus in languages without a label file fall back to English labels, and the editor tells the owner.

Allergen names are safety information. Take them from the official text of Annex II of [Regulation (EU) No 1169/2011](https://eur-lex.europa.eu/eli/reg/2011/1169/oj) in that language, or from the country's own food labelling law, not from a translation tool. If you cannot confirm a name, leave its line out: guests see that one in English, and the editor names it to the owner. `bs.json` does this for molluscs. Every other label must be there; `npm test` checks it.

## Add a tag or allergen icon

Icons are `src/icons/<id>.svg`: a 24×24 `viewBox`, strokes only (the CSS sets `stroke: currentColor`). Allergens are the fixed EU list in `src/core/schema.ts`; adding a **tag** means adding it to `TAGS` there and a label for it in every file in `src/i18n/`.

## Add a setting

1. Add an **optional** field with a default to the `theme` block in `src/core/schema.ts`, and its default to `resolveTheme` in `src/core/theme.ts`.
2. Express it as one CSS variable or one attribute on the menu root (`rootAttributes`), and style it in CSS.
3. Add a control to the editor's Style panel and a fixture in `build/fixtures.ts`.

Existing menus do not have the field, so they keep looking the same.

## Change the menu format

If a change is not just a new optional field, bump `CURRENT_SCHEMA_VERSION` in `src/core/migrate.ts` and add a step that turns a version N document into N+1. Newer code must always read menus made by older code: an owner's only copy may be an export from years ago. Add a test with a version N menu.

## Tests

```sh
npm run check                                   # types, lint, unit tests
npx playwright test --project guest --project editor
npx playwright test --project visual            # visual snapshots of every layout × preset
npx playwright test --project visual --update-snapshots   # after a deliberate visual change
```

Visual baselines are per operating system; they are checked locally rather than in CI. The `scripts/demo-photos.mjs` script redraws the illustrated demo photos. What each test guarantees is listed in [Testing](testing.md).
