# Contributing

Thanks for helping. This project serves bar and restaurant owners who are not developers, so most good contributions make something simpler, clearer or more reliable for them.

**Need help setting up your own menu?** You do not need anything on this page. Follow [Set up your own menu](docs/setup.md), and if you are stuck, [open a help request](https://github.com/antekonjevic/bring-your-own-menu/issues/new/choose).

## Before you start

- **Scope is fixed by [Scope and architecture](docs/architecture.md).** The menu only shows the menu: no ordering, payments, accounts, cookies, tracking or server. Ideas outside this scope are welcome as issues for discussion, but pull requests for them will not be merged.
- **Many additions need no discussion**: a preset, layout, font, label language or icon is added as new files. See [Extending](docs/extending.md).
- For anything larger, open an issue first so we can agree on the approach.

## Set up

You need Node.js 22 or later.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run dev                        # the editor, with hot reload
```

## Rules that keep owners safe

- **Never break an existing menu.** Owners export a `menu.zip` once and keep syncing new code. A change to the menu format needs a migration and a test with an old bundle ([Extending → Change the menu format](docs/extending.md#change-the-menu-format)).
- **Never touch the `menu/` folder** apart from its README. A file there would be published by every new fork, and changes there make **Sync fork** conflict. A test enforces this.
- **Keep the `main` branch ready to use.** Every fork syncs straight from it.
- **Guests download no framework.** The guest page is pre-rendered HTML with one small script, and works with JavaScript off.
- **The guides are part of the product.** If you change a button label, a step or the workflow, update the guides in `docs/` in the same pull request. The docs tests check links, step order and the labels the guides quote.

## Before opening a pull request

```sh
npm run check      # types, lint, unit tests
npm run test:e2e   # builds the site, then the browser tests, including visual snapshots
```

After a deliberate visual change, update the snapshots with `npx playwright test --project visual --update-snapshots` and include them. [Testing](docs/testing.md) explains what each test covers, and lists the manual check on a real fork to do when you change the deploy workflow or the setup guide.

Write in plain English for owners: short sentences, the exact names of buttons in **bold**, no jargon.

## Licence

By contributing, you agree that your contribution is licensed under the [MIT Licence](LICENSE). Fonts must be under the SIL Open Font License or similar.
