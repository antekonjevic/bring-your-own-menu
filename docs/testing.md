# Testing

For contributors. Owners never run any of this.

```sh
npm run check      # types, lint, unit tests (a few seconds)
npm run test:e2e   # builds the site, then the browser tests (about a minute)
```

Both run on every pull request ([.github/workflows/checks.yml](../.github/workflows/checks.yml)), except the visual snapshots, which are platform-specific and checked locally (see [Extending](extending.md)).

## What the tests guarantee

The owner's path is: build the menu in the editor on the project's site → export `menu.zip` → fork → upload to `menu/` → run **Publish menu** → (custom domain) → QR code. Each step has tests behind it.

| Step | What is checked | Where |
|------|-----------------|-------|
| Build the menu | Validation explains every problem in plain words; CSV import; presets stay readable (WCAG AA); drafts survive closing the browser; a 100-item, 50-photo menu stays responsive | `tests/unit/schema`, `csv`, `theme`; `tests/e2e/editor` |
| Export | The bundle round-trips texts and photos; unsafe paths, fake images and scripted SVGs are refused; the size limit holds | `tests/unit/bundle`; `tests/e2e/editor` (round trip) |
| Editor on the project site | No QR code until the owner types an address; a `github.io` address gives links to *their* fork's upload page and workflow, never the project's; a custom domain gives the QR code only | `tests/unit/site`; `tests/e2e/editor` |
| Upload | The newest export wins, even as `menu (1).zip`; a stray `menu.json` is pointed out; the project itself ships no bundle that forks would inherit | `tests/unit/choose`, `upstream`; `tests/e2e/build` |
| Publish menu workflow | Started by hand only; Pages permissions; site address from the Pages settings; `dist` uploaded; deploy only after a good build; only `actions/*` actions; Node version matches `engines` | `tests/unit/workflow` |
| The build | A broken bundle fails with an actionable summary and deploys nothing; with no bundle, the welcome screen, demos and editor; a custom domain ends up in canonical and share links | `tests/e2e/build` |
| The published menu | Works without JavaScript, under a project path, in the guest's language; no cookies or third-party requests; stays under 40 KB compressed; looks the same as the editor's preview | `tests/unit/render`; `tests/e2e/guest`, `visual`, `editor` |
| Reopening | The editor on the owner's site opens the published menu, identical to what was exported, and fills in the site's own address for the QR code | `tests/e2e/editor` (round trip) |
| The guides | Every link and heading anchor resolves; the setup guide keeps the steps in order; every upload is followed by **Run workflow**; every editor label the guides quote exists in the editor | `tests/unit/docs` |

## Before a release: one real fork

GitHub itself (forking, Actions in a fork, Pages, DNS) cannot be tested from here. Before tagging a release, or after changing the workflow or the setup guide, walk through [the setup guide](setup.md) on a test account, word for word:

1. Build a small menu with one photo on the project's site and export it.
2. Fork into a test account or organisation, upload `menu.zip` to `menu/`, set **Pages → Source → GitHub Actions**.
3. Enable workflows, run **Publish menu**. Expect a green tick and **Your menu was published** in the summary.
4. Open the site and `/edit/`: the editor opens the published menu, and its export panel shows the site's address and links to the fork.
5. Upload a broken file (rename any text file to `menu.zip`) and run again. Expect a red cross with a plain explanation, and the previous menu still live.
6. If you have a spare domain: add a subdomain as in [Using your own domain](custom-domain.md), run **Publish menu** again, and check that the page's canonical link uses it.
7. In the upstream repository, make a trivial commit, then **Sync fork** in the test fork and run **Publish menu**: the menu is unchanged.

Note anything in the guide that did not match what GitHub showed, and fix the guide.
