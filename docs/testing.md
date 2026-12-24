# Testing

For contributors. Owners never run any of this.

```sh
npm run check      # types, lint, unit tests (a few seconds)
npm run test:e2e   # builds the project's site, then the browser tests (about a minute)
```

Both run on every pull request ([.github/workflows/checks.yml](../.github/workflows/checks.yml)), except the visual snapshots, which are platform-specific and checked locally (see [Extending](extending.md)).

## What the tests guarantee

The owner's path is: build the menu in the editor on the project's site → export `menu-site.zip` → upload it to their own hosting → QR code. Each step has tests behind it, except the host itself.

| Step | What is checked | Where |
|------|-----------------|-------|
| Build the menu | Validation explains every problem in plain words; CSV import; presets stay readable (WCAG AA); drafts survive closing the browser, two open tabs, and full or blocked storage; changing the default language loses no text; a 100-item, 50-photo menu stays responsive | `tests/unit/schema`, `csv`, `csv-import`, `csv-decode`, `price`, `theme`, `draft`; `tests/e2e/editor`, `draft.editor`, `items.editor`, `csv-import.editor` |
| The menu's address | No QR code until the owner types an address; it is normalised to a form the menu format accepts, stored in the menu, and never defaults to the project's own site | `tests/unit/site`, `schema`; `tests/e2e/editor` |
| Export | The zip is a complete website and nothing else; it holds its own source; rendering is deterministic, and stylesheet and script are named after their content; the size limit holds | `tests/unit/render`, `bundle`; `tests/e2e/editor` (round trip) |
| Browser and Node agree | The website the editor exports and the one `npm run render` writes from the same zip have the same files, the same bytes outside the pages, and the same pages as a browser parses them | `tests/e2e/editor` (round trip) |
| Hosted anywhere | The exported website, unzipped and served from a folder of a plain file server, loads every file, breaks none of its own Content Security Policy, and switches language | `tests/e2e/editor` (round trip); `tests/e2e/guest` |
| The published menu | Works without JavaScript, in a folder, in the guest's language; no cookies or third-party requests; stays under 40 KB compressed; looks the same as the editor's preview | `tests/unit/render`; `tests/e2e/guest`, `visual`, `editor` |
| Reopening | The exported zip, imported into a fresh browser, gives back the same menu, photos and address; a zip re-made from the unzipped folder opens; a `menu.zip` from before still opens; unsafe paths, fake images, scripted SVGs and stray files are refused | `tests/unit/bundle`; `tests/e2e/editor` |
| The project's own site | The welcome page, the editor and the demos, with no menu of its own; the welcome page does not send owners to GitHub Pages | `tests/e2e/build`, `guest` |
| The command line | `npm run render` refuses a broken, foreign or too-new file in plain words and writes nothing | `tests/e2e/build` |
| The guides | Every link and heading anchor resolves; the setup guide keeps the steps in order; no owner guide mentions forks or workflows; every editor label the guides quote exists in the editor | `tests/unit/docs` |

## Before a release: one real host

Other people's hosting (control panels, upload pages, DNS) cannot be tested from here. Before tagging a release, or after changing the export or the hosting guide, walk through [the setup guide](setup.md) and [Putting your menu online](hosting.md), word for word:

1. Build a small menu with one photo and two languages on the project's site, type an address and export it.
2. Upload `menu-site.zip` to a host of each kind the guide describes: a File Manager with **Extract**, and a host with a browser upload. Put one copy at the top of a domain and one in a folder.
3. Open each address on a phone. Check the photo, the fonts, the language switch and the browser's console (no Content Security Policy errors).
4. Check the page's canonical link shows the address you typed, and scan the QR code from the editor.
5. Export a changed menu and upload it over the old one. The address shows the new menu.
6. In a private window, import the exported zip into the editor. It opens with every text, photo and the address.

Note anything in the guides that did not match what the host showed, and fix the guides.
