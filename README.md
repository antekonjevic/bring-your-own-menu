# Bring Your Own Menu

A free QR menu website for one bar or restaurant, built in your browser and hosted wherever you like.

Guests scan a QR code and see a fast, clean menu in their browser: in their language, with or without photos, readable on a slow connection. It only shows the menu. There is no ordering, no payments, no accounts, no cookies and no tracking.

You build the menu in a browser-based editor and export it as one file, `menu-site.zip`. That file is the finished website: plain pages, photos and fonts, with nothing to install and nothing to run. You upload it to any web hosting, such as the one your venue's website is already on. There is no server of ours in between, no database and no fee to this project, and everything stays yours: the content, the hosting and the domain.

**Try it first, no account needed:** [the editor](https://bring-your-own-menu.konjevicante.com/edit/) and [the demo menus](https://bring-your-own-menu.konjevicante.com/) run on this project's own site.

## Set up your own menu

You need your menu, somewhere to host a website, and about 30 minutes. No terminal, no code. **→ [Step-by-step setup guide](docs/setup.md)**

1. **Build your menu** in the editor on this project's site: <https://bring-your-own-menu.konjevicante.com/edit/>. Fill in the forms (or import a spreadsheet), add photos, pick a look, and check the live preview. Your work is saved in your browser as you go.
2. **Export** it: **Export & QR → Export website**. You get one file, `menu-site.zip`.
3. **Put it online**: upload the file to your web hosting. → [Putting your menu online](docs/hosting.md)
4. **QR code**: type your menu's address in the editor, download the code and print it. → [QR code](docs/qr-code.md)

To change the menu later: open the editor (it remembers your menu; on another device, import your last `menu-site.zip`), change it, export, and upload the new file in place of the old one. → [Publishing and updating](docs/publishing.md)

Something not working? → [Troubleshooting](docs/troubleshooting.md)

## What you get

- Three layouts (a text list, rows with small photos, cards with large photos) and four ready-made styles, plus your logo, brand colour and fonts
- Up to 12 languages, each on its own page; guests get their own language automatically on their first visit. The allergen names and other words the app adds are ready in 23 languages; in any other language they stay in English, and the editor tells you so
- Several prices per item (glass and bottle, small and large), the 14 EU allergens and diet tags as icons with a legend
- Sold-out items, and a "temporarily unavailable" screen for seasonal closures, so the QR code always lands on a real page
- Fast on bad phone connections: the page is plain HTML with no framework, photos load lazily, and it works with JavaScript off

## Good to know

- **Hosting is yours to choose, and not part of this project.** The exported website works on any host that serves plain files, at the top of a domain or in a folder. Check your host's terms and prices; this project hosts no venue's menu.
- **Everything in the menu is public**, including a Wi-Fi password if you add one.
- **You decide when changes go live.** Nothing changes for guests until you upload a new export.
- **The export is also your backup.** `menu-site.zip` opens in the editor again, on any device, with every text and photo.
- **New features need no upgrade.** The editor on the project's site is always the current version: export again and your menu has them.

## For developers

The guest menu, the editor's live preview and the export all use the same Vue components, so the preview and the published page cannot drift apart. Guests download no framework: the export pre-renders static HTML, in the owner's browser. See [docs/extending.md](docs/extending.md) to add a preset, layout, font or label language, and [docs/architecture.md](docs/architecture.md) for scope and architecture.

```sh
npm install
npm run dev        # the editor, with hot reload
npm run build      # the project's site (welcome page, editor, demos), into dist/
npm run preview    # serve dist/ locally
npm run render -- menu-site.zip out/   # an exported menu, rendered again from the command line
npm run check      # types, lint, unit tests
npm run test:e2e   # browser tests, including visual snapshots
```

`dist/` is a static site too, so you can host your own copy of the editor anywhere. This project's copy is deployed to its own web server by [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

What the tests cover, and what to check by hand before a release, is in [docs/testing.md](docs/testing.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

The menu format is described by [schema/menu.schema.json](schema/menu.schema.json), generated from `src/core/schema.ts` with `npm run schema`.

## Licence

MIT. The fonts in `src/fonts` are under the SIL Open Font License; see `src/fonts/licenses`.
