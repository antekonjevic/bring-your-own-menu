# Security

## Reporting a vulnerability

Please do not report security problems in public issues. Use GitHub's private reporting instead: on the project's page, open **Security → Report a vulnerability** ([direct link](https://github.com/antekonjevic/bring-your-own-menu/security/advisories/new)).

Include what an attacker could do, and the steps or a `menu.zip` that shows it. You will get a reply within a week.

## What matters most here

Every site built from this project is static: there is no server, database or login. The main risks are therefore in what the build and the guest page do with an uploaded `menu.zip`, for example:

- a bundle that makes the build read or write files outside the bundle,
- a bundle whose content runs script in a guest's browser (through text, an SVG, a font or a file name),
- anything that makes the deploy workflow do more than build and publish the site.

Owners update by syncing their fork, so a fix reaches them once it is on `main` and they click **Sync fork** and run **Publish menu**.

## Things that are public by design

The menu, its photos, its texts (including a Wi-Fi password, if the owner adds one) and the repository's history are public. The editor warns about this on every export. This is not a vulnerability.
