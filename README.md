# Bring Your Own Menu

A free QR menu website for one bar or restaurant, hosted on GitHub Pages.

Guests scan a QR code and see a fast, clean menu in their browser: in their language, with or without photos, readable on a slow connection. It only shows the menu. There is no ordering, no payments, no accounts, no cookies and no tracking.

You build the menu in a browser-based editor, export it as one file (`menu.zip`), add that file to your own copy (fork) of this repository, and run the **Publish menu** workflow. A couple of minutes later your menu is live on GitHub Pages. There is no server, no database and no monthly fee, and everything stays yours: the repository, the content and the domain.

**Try it first, no account needed:** [the editor](https://antekonjevic.github.io/bring-your-own-menu/edit/) and [the demo menus](https://antekonjevic.github.io/bring-your-own-menu/) run on this project's own site.

## Set up your own menu

You need a free GitHub account and about 30 minutes. No terminal, no code. **→ [Step-by-step setup guide](docs/setup.md)**

1. **Build your menu** in the editor on this project's site: <https://antekonjevic.github.io/bring-your-own-menu/edit/>. Fill in the forms (or import a spreadsheet), add photos, pick a look, and check the live preview. Your work is saved in your browser as you go.
2. **Export** it: **Export & QR → Export menu.zip**. You get one file, `menu.zip`.
3. **Fork** this repository: click **Fork** at the top of this page, name it (the name becomes part of your address), then **Create fork**.
4. **Upload** `menu.zip` into your fork's `menu` folder: **Add file → Upload files**, then **Commit changes**.
5. **Turn on GitHub Pages** in your fork: **Settings → Pages → Source: GitHub Actions**.
6. **Run the workflow**: in your fork's **Actions** tab, enable workflows, click **Publish menu**, then **Run workflow**. About two minutes later your menu is live at `https://<your-user-name>.github.io/<repository-name>/`.
7. **Custom domain** (optional): point a domain such as `menu.your-venue.com` at your site. → [Custom domain](docs/custom-domain.md)
8. **QR code**: download it from the editor and print it. → [QR code](docs/qr-code.md)

To change the menu later: open `/edit/` on your own site (it opens your published menu), change it, export, upload, and run **Publish menu** again. → [Publishing and updating](docs/publishing.md). To get new features and fixes: click **Sync fork** on GitHub, then run **Publish menu**. → [Upgrading](docs/upgrading.md)

Something not working? → [Troubleshooting](docs/troubleshooting.md)

## What you get

- Three layouts (a text list, rows with small photos, cards with large photos) and four ready-made styles, plus your logo, brand colour and fonts
- Any number of languages, each on its own page; guests get their own language automatically on their first visit
- Several prices per item (glass and bottle, small and large), the 14 EU allergens and diet tags as icons with a legend
- Sold-out items, and a "temporarily unavailable" screen for seasonal closures, so the QR code always lands on a real page
- Fast on bad phone connections: the page is plain HTML with no framework, photos load lazily, and it works with JavaScript off

## Good to know

- **Everything is public.** Your repository and its history are public, and so is everything in the menu, including a Wi-Fi password if you add one.
- **You decide when changes go live.** Uploading a file does not change the site; running **Publish menu** does. A run takes about two minutes, and guests who opened the menu recently can see the old version for up to 10 more minutes.
- **One copy is one venue.** GitHub allows one fork of a repository per account; for a second venue, use a GitHub organisation (free) or a second account.
- **A broken upload cannot take your menu down.** If the uploaded file has a problem, the run stops before publishing, tells you what to fix, and the previous menu stays live.

## For developers

The guest menu, the editor's live preview and the build all use the same Vue components, so the preview and the published page cannot drift apart. Guests download no framework: the build pre-renders static HTML. See [docs/extending.md](docs/extending.md) to add a preset, layout, font or label language, and [docs/architecture.md](docs/architecture.md) for scope and architecture.

```sh
npm install
npm run dev        # the editor, with hot reload
npm run build      # the site, into dist/ (uses the newest bundle in menu/, or the demos)
npm run preview    # serve dist/ locally
npm run check      # types, lint, unit tests
npm run test:e2e   # browser tests, including visual snapshots
```

What the tests cover, and what to check by hand before a release, is in [docs/testing.md](docs/testing.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

The menu format is described by [schema/menu.schema.json](schema/menu.schema.json), generated from `src/core/schema.ts` with `npm run schema`.

## Licence

MIT. The fonts in `src/fonts` are under the SIL Open Font License; see `src/fonts/licenses`.
