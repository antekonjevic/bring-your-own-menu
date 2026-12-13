# Scope and architecture

For contributors: what this project is for, what it deliberately does not do, and how the pieces fit together. Owners do not need this page; see [Set up your own menu](setup.md).

## What it is

A repository that anyone can fork to get a free QR menu website for one bar or restaurant, hosted on GitHub Pages. It contains the guest-facing menu, a browser-based editor, and a GitHub Actions workflow that builds and deploys the site. The venue's content lives in one exported file, `menu.zip`.

## Principles

1. **The owner owns everything.** The repository, the content, the domain and the hosting account are theirs. Nothing depends on this project staying around.
2. **A browser is the only tool.** Setup and every later update use the editor and the GitHub web interface. No terminal, no git client, no code editing.
3. **Code and content never mix.** The code lives everywhere except `menu/`; the owner's content lives only in `menu/`. This is what makes **Sync fork** conflict-free.
4. **What is published is checked and frozen.** The build validates the bundle and bakes it into a static site. A bad bundle fails the build and the previous menu stays live.
5. **Minimal, simple, clean**: for guests, for owners, for the content format and for the code.

## Scope

**In scope**

- A guest menu: venue header (logo, name, tagline, address, hours, Wi-Fi, phone), sections with a sticky nav, items with one or more prices and an optional photo, the 14 EU allergens and diet tags as icons with a legend, sold-out items, footer notes, and a "temporarily unavailable" screen.
- Any number of languages, translated by hand, each on its own page (`/`, `/hr/`, `/de/`). A first visit picks the guest's browser language if the venue has it.
- Styling from fixed lists: layouts, presets, brand colours, a heading and a body font, and a few detail settings ([Design reference](design.md)).
- An editor at `/edit/`: forms for everything, import from a bundle, a `menu.json` or a CSV, photos resized in the browser, a live preview, validation as you type, a draft saved in the browser, export to `menu.zip`, and a QR code.
- A deploy workflow that validates the bundle, pre-renders the site and deploys it to Pages, started by hand.
- Owner guides in `docs/`, and demo menus in `examples/`.

**Out of scope, by design**

- Ordering, carts, payments, tips, waiter calls, reservations.
- A hosted service: no onboarding, registry of venues, shared domain or billing.
- Accounts, logins, staff roles, an admin backend; server-side code, databases or APIs.
- Several venues in one fork; private or password-protected menus.
- Anything that needs a terminal, a git client or a code change from owners.
- Table-specific QR codes, POS or inventory integration, automatic translation, time-based menus.
- Video, PDF menus, embeddable widgets; custom CSS or HTML, uploaded fonts, background images, a page builder, per-item styling.
- Cookies, tracking, analytics, third-party scripts or fonts.

## Stack

| Part | Choice | Notes |
|------|--------|-------|
| Language and build | TypeScript (strict), Vite | |
| UI | Vue 3 single-file components | Runs in the build and in the editor. Guests download none of it |
| Pre-render | A short Node script using Vue's server renderer | No meta-framework |
| Styling | Plain CSS with custom properties | A preset is a set of variable values |
| Schema | Zod, defined once | Gives the TypeScript types, validation in the editor and the build, and the published [JSON Schema](../schema/menu.schema.json) |
| Editor state | Vue reactivity, IndexedDB for the draft | One screen, one document. No store, no router |
| Zip | fflate | Editor (write, read) and build (read) |
| QR code | qrcode-generator | Editor only |
| Tests | Vitest and Playwright | See [Testing](testing.md) |
| Deploy | GitHub's official Pages actions | |

## One renderer, three users

The menu is a set of Vue components that take a validated `menu.json` and a language and produce markup. Three things use them:

| User | How | Output |
|------|-----|--------|
| The build | Renders them to a string in Node | Static HTML, one page per language |
| The editor preview | Mounts them live in the browser | What the owner sees while editing |
| The demo menus | Same as the build, from `examples/` | `/demo/<name>/` |

The preview and the published page therefore cannot drift apart. Where each piece lives, and how to add a preset, layout, font, label language or setting, is in [Extending](extending.md).

## The bundle: `menu.zip`

```
menu.zip
├── menu.json              content and theme
└── assets/
    ├── logo.svg           optional
    └── items/
        └── house-red.webp
```

- Written by the editor. It is a plain zip of readable files, so the owner's content is never locked into this project.
- At most 20 MB (GitHub's web upload accepts 25 MB), roughly 200 photos at the editor's photo size.
- Photos are resized, never cropped; the layout crops them when showing them.
- Every `menu.json` records its `schemaVersion`. Newer code always reads menus made by older code (`src/core/migrate.ts`), because owners upload a bundle once and keep syncing.
- Upstream never contains a bundle in `menu/`. The build uses the most recently exported bundle it finds there, so a browser-renamed `menu (1).zip` still works.

## What a deploy does

`.github/workflows/deploy.yml` runs only when started by hand (**Actions → Publish menu → Run workflow**); uploads and syncs never deploy by themselves.

1. Install dependencies and build the code.
2. Look in `menu/` for bundles and take the most recently exported one.
3. If there is none, build the welcome screen, the editor and the demo menus, and go to step 7.
4. Unpack the bundle with safety checks: no paths outside the bundle, only `menu.json` and image files under `assets/`, size limits.
5. Migrate to the current `schemaVersion` and validate. On failure, write a plain-language summary to the run and stop. The live site is untouched.
6. Pre-render one page per language, write the theme stylesheet, copy the photos and the fonts the menu uses, copy the bundle so the editor can reopen it, and add the editor.
7. Upload and deploy to Pages.

All output uses relative paths, so the same build works at `https://<user>.github.io/<repo>/` and at a custom domain. The address from the Pages settings is used only for canonical and share links.

| Path | Before a menu is published | After |
|------|----------------------------|-------|
| `/` | Welcome screen, with links to the editor, the setup guide and the demos | The menu, in the default language |
| `/<lang>/` | Not built | The menu in each other language |
| `/edit/` | The editor | The editor, which opens the published menu |
| `/demo/<name>/` | Demo menus | Not built |

## What a guest downloads

| File | Notes |
|------|-------|
| The page | Pre-rendered HTML for their language |
| One stylesheet | Base, the layouts the menu uses, the theme variables |
| One small script | Sticky-nav highlight; on a first visit to `/`, the switch to the guest's browser language |
| Up to two fonts | Latin and Latin Extended subsets |
| Logo and photos | Photos lazy-loaded with reserved space |

Styling reaches the page as CSS variables in a generated stylesheet and as attributes on the menu root, never as inline styles, so the page's Content Security Policy can forbid them.

## Requirements

- **Performance:** page, stylesheet and script under 40 KB compressed, with no framework code. Photos never delay or shift the text.
- **No JavaScript needed:** the menu is fully readable without it.
- **Accessibility:** WCAG 2.2 AA contrast for every preset, semantic HTML, respects the system font size and reduced motion.
- **Privacy:** no cookies, no third-party requests, no analytics. The editor's draft stays in the owner's browser.
- **Security:** HTTPS only; a Content Security Policy in the page itself, since Pages cannot send headers; all venue content escaped; the editor has no privileges and cannot change the site.
- **Resilience:** the QR code always lands on a real page (menu, paused or welcome). A failed build never replaces a working site.
- **Browsers:** guests on current and previous mobile Safari, Chrome and Samsung Internet; the editor on current desktop Chrome, Edge, Firefox and Safari.

## Known limits

| Limit | Why it is accepted |
|-------|--------------------|
| Owners need a GitHub account and must follow a multi-step guide | The alternative is running a service, which this project rules out |
| Every update is export, upload, run the workflow | Fine for menus that change a few times a season |
| Fixes reach a venue only when its owner clicks **Sync fork** | Owners own their copy; `main` stays releasable so syncing is always safe |
| GitHub Pages serves files with a fixed 10-minute browser cache | Returning guests see a new menu within about 10 minutes; code files have content-hashed names |
| Everything is public: the fork, its history and every past bundle | Menus are public by nature; the editor warns before every export |
| One fork per GitHub account | GitHub's rule; the setup guide explains using an organisation |
| The draft lives in one browser | The published menu can always be reopened, and an export is a full backup |
