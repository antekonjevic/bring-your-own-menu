# Scope and architecture

For contributors: what this project is for, what it deliberately does not do, and how the pieces fit together. Owners do not need this page; see [Set up your own menu](setup.md).

## What it is

A browser-based editor that turns one bar's or restaurant's menu into a finished static website, which the owner hosts wherever they like. The repository contains the guest-facing menu, the editor, and the build of the project's own site (the editor, a welcome page and demo menus). A venue's content and its compiled website travel together in one exported file, `menu-site.zip`.

## Principles

1. **The owner owns everything.** The content, the domain and the hosting account are theirs. Nothing depends on this project staying around: the export is a plain website that keeps working, and it holds its own source.
2. **A browser is the only tool.** Building, exporting and updating use the editor and the host's own upload page. No terminal, no git client, no code editing.
3. **The export is the website.** What the owner downloads is exactly what guests get: compiled in the owner's browser, with nothing left to build and no host-specific step.
4. **Any host.** The website is plain files with relative paths. It makes no assumption about the host beyond "serves files, answers a folder with its `index.html`".
5. **What is exported is checked.** The editor validates the menu before it renders it. A menu with a problem cannot be exported.
6. **Minimal, simple, clean**: for guests, for owners, for the content format and for the code.

## Scope

**In scope**

- A guest menu: venue header (logo, name, tagline, address, hours, Wi-Fi, phone), sections with a sticky nav, items with one or more prices and an optional photo, the 14 EU allergens and diet tags as icons with a legend, sold-out items, footer notes, and a "temporarily unavailable" screen.
- Up to 12 languages (`LIMITS` in `src/core/schema.ts`), translated by hand, each on its own page (`/`, `/hr/`, `/de/`). A first visit picks the guest's browser language if the venue has it.
- Styling from fixed lists: layouts, presets, brand colours, a heading and a body font, and a few detail settings ([Design reference](design.md)).
- An editor: forms for everything, import from an earlier export, a `menu.json` or a CSV, photos resized in the browser, a live preview, validation as you type, a draft saved in the browser, export to a finished website, and a QR code.
- Owner guides in `docs/`, and demo menus in `examples/`.

**Out of scope, by design**

- Hosting menus. This project hosts its own site and nothing else; it has no deploy step for venues and recommends no host as its own.
- Ordering, carts, payments, tips, waiter calls, reservations.
- A hosted service: no onboarding, registry of venues, shared domain or billing.
- Accounts, logins, staff roles, an admin backend; server-side code, databases or APIs.
- Private or password-protected menus.
- Anything that needs a terminal, a git client or a code change from owners.
- Table-specific QR codes, POS or inventory integration, automatic translation, time-based menus.
- Video, PDF menus, embeddable widgets; custom CSS or HTML, uploaded fonts, background images, a page builder, per-item styling.
- Cookies, tracking, analytics, third-party scripts or fonts.

## Stack

| Part | Choice | Notes |
|------|--------|-------|
| Language and build | TypeScript (strict), Vite | |
| UI | Vue 3 single-file components | Runs in the editor, at export and in Node. Guests download none of it |
| Pre-render | Vue's server renderer, in the browser | `src/site/render.ts`; no meta-framework |
| Styling | Plain CSS with custom properties | A preset is a set of variable values |
| Schema | Zod, defined once | Gives the TypeScript types, validation in the editor and at export, and the published [JSON Schema](../schema/menu.schema.json) |
| Editor state | Vue reactivity, IndexedDB for the draft | One screen, one document, edited in one tab at a time. No store, no router |
| Zip | fflate | Editor (write, read) and the command line (read) |
| QR code | qrcode-generator | Editor only |
| Tests | Vitest and Playwright | See [Testing](testing.md) |

## One renderer, three users

The menu is a set of Vue components that take a validated `menu.json` and a language and produce markup. Three things use them:

| User | How | Output |
|------|-----|--------|
| The export | Renders them to a string in the owner's browser | Static HTML, one page per language, inside `menu-site.zip` |
| The editor preview | Mounts them live in the browser | What the owner sees while editing |
| Node | Renders them to a string with the same function | The demo menus at `/demo/<name>/`, the visual test fixtures, and `npm run render` |

The preview and the published page therefore cannot drift apart. `src/site/render.ts` is the one function behind the first and third rows: it takes a menu and its images as bytes and returns the website as a map of paths to bytes. It uses no file system, no Node API and no DOM, so the browser and Node produce the same files. Where each piece lives, and how to add a preset, layout, font, label language or setting, is in [Extending](extending.md).

## The exported website

```
menu-site.zip
├── index.html             the menu in the default language
├── hr/index.html          one folder per other language
├── static/
│   ├── menu.<hash>.css    base, the layouts the menu uses, the theme variables
│   ├── menu.<hash>.js     the one small script
│   └── fonts/             the one or two families the menu uses
├── assets/
│   ├── logo.svg           optional
│   └── items/
│       └── house-red.webp
└── menu.json              content and theme
```

- Written by the editor, in the browser. It is a plain zip of readable files, with the website at its top level, so it can be unzipped into a web folder or handed to a host that takes a zip.
- **`menu.json` and `assets/` are the source** (the *bundle*); everything else is generated from them. Importing the zip reads only those two and ignores the generated files, so the same file is both the deployable website and the owner's backup, and the content is never locked into this project.
- A `menu.zip` from before the export was a website holds just the bundle, and still imports.
- At most 20 MB, roughly 200 photos at the editor's photo size, which fits the upload limits of the common hosts.
- Photos are resized, never cropped; the layout crops them when showing them.
- Every `menu.json` records its `schemaVersion`. Newer code always reads menus made by older code (`src/core/migrate.ts`).
- The menu's address, when the owner has typed it, is stored in `menu.json` (`settings.url`). It is used for canonical, alternate-language and share links and for the QR code, and nowhere else: every link between the site's own files is relative.

## What an export does

All of it runs in the owner's browser when they click **Export website**.

1. Collect the draft and the images it refers to.
2. Validate. On a problem, stop and say what to fix; nothing is downloaded.
3. Pre-render one page per language, write the theme stylesheet and the guest script under content-hashed names, and fetch the fonts the menu uses from the editor's own files.
4. Add the photos and `menu.json`.
5. Zip and download.

There is no deploy. The owner uploads the file to their host ([Putting your menu online](hosting.md)).

Importing treats every zip as untrusted, since it may come from anywhere: no paths outside the zip, only `menu.json` and image files under `assets/` besides the generated files it skips, images checked against their type, size limits. SVGs go through `src/core/svg.ts`, the same check as a logo chosen in the editor: only known drawing elements, attributes and style values stay, other harmless content (such as a drawing program's own data) is taken out, and a file with a script or a link to another site is refused.

## The project's own site

`npm run build` writes this project's site into `dist/`; `.github/workflows/deploy.yml` deploys it to the project's web server. It never contains a venue's menu.

| Path | Content |
|------|---------|
| `/` | Welcome page, with links to the editor, the setup guide and the demos |
| `/edit/` | The editor |
| `/demo/<name>/` | Demo menus, rendered from `examples/` |

`dist/` is itself a static site with relative paths, so anyone can host their own copy of the editor.

## What a guest downloads

| File | Notes |
|------|-------|
| The page | Pre-rendered HTML for their language |
| One stylesheet | Base, the layouts the menu uses, the theme variables |
| One small script | Sticky-nav highlight; on a first visit to `/`, the switch to the guest's browser language. A guest who picks a language keeps it: the links between languages ask the browser to send the referrer within the site, whatever the host's own setting, and nothing is stored |
| Up to two fonts | Latin and Latin Extended subsets |
| Logo and photos | Photos lazy-loaded with reserved space |

Styling reaches the page as CSS variables in a generated stylesheet and as attributes on the menu root, never as inline styles, so the page's Content Security Policy can forbid them.

## Requirements

- **Performance:** page, stylesheet and script under 40 KB compressed, with no framework code. Photos never delay or shift the text.
- **No JavaScript needed:** the menu is fully readable without it.
- **Accessibility:** WCAG 2.2 AA contrast for every preset, semantic HTML, respects the system font size and reduced motion.
- **Privacy:** no cookies, no third-party requests, no analytics. The editor's draft stays in the owner's browser, and so does the export until the owner uploads it.
- **Security:** a Content Security Policy in the page itself, since the host is unknown and may send no headers; all venue content escaped; the editor has no privileges and cannot change any site.
- **Portability:** relative paths only; the same files work at a domain's root and in a folder, on any host that serves files.
- **Resilience:** the QR code always lands on a real page (menu or paused). An invalid menu cannot be exported.
- **Browsers:** guests on current and previous mobile Safari, Chrome and Samsung Internet; the editor on current desktop Chrome, Edge, Firefox and Safari.

## Known limits

| Limit | Why it is accepted |
|-------|--------------------|
| Owners need web hosting and must upload a file to it | The alternative is hosting menus for them, which this project rules out |
| Every update is export, then upload | Fine for menus that change a few times a season |
| Hosting differs from host to host, so the guide cannot be exact for everyone | The website asks nothing unusual of a host; the guide covers the common cases |
| How long a guest's browser keeps an old menu depends on the host's caching | Stylesheet and script have content-hashed names; pages and photos follow the host |
| Everything is public, including `menu.json` | Menus are public by nature; the editor says so next to the Wi-Fi password and after an export |
| The draft lives in one browser | An export is a full backup, and it opens again on any device |
