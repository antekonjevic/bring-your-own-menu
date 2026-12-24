# Security

## Reporting a vulnerability

Please do not report security problems in public issues. Use GitHub's private reporting instead: on the project's page, open **Security → Report a vulnerability** ([direct link](https://github.com/antekonjevic/bring-your-own-menu/security/advisories/new)).

Include what an attacker could do, and the steps or an exported zip that shows it. You will get a reply within a week.

## What matters most here

Every website exported from this project is static: there is no server, database or login, and each owner hosts their own. The main risks are therefore in what the editor and the guest page do with a menu, for example:

- a menu whose content runs script in a guest's browser (through text, an SVG, a font or a file name). SVG logos are checked against a list of what is allowed, in `src/core/svg.ts`,
- a zip that, when imported into the editor, runs script there, or makes `npm run render` read or write files outside its output folder,
- anything in an exported website that contacts another site, or weakens its own Content Security Policy.

The export runs in the owner's browser, on the project's site. A fix reaches owners once it is deployed there; a menu that is already online gets it when its owner exports and uploads again.

## Things that are public by design

The menu, its photos and its texts (including a Wi-Fi password, if the owner adds one) are public, and so is the `menu.json` inside the exported website. The editor says so next to the Wi-Fi password and after an export. This is not a vulnerability.
