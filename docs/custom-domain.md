# Using your own domain

Your menu works at `https://<your-user-name>.github.io/<repository-name>/` with no extra setup. If you own a domain, you can show the menu at an address such as `menu.your-venue.com` instead. It stays free; you only pay your domain provider for the domain itself.

**Do this before printing QR codes**, so the codes hold the final address.

You need:

- your menu already live at its `github.io` address ([Set up your own menu](setup.md), steps 1–7), and
- access to your domain's DNS settings, at the company where you bought the domain or wherever its DNS is managed (for example Cloudflare).

The whole setup is five steps:

1. [Choose the address](#1-choose-the-address)
2. [Verify the domain with GitHub](#2-verify-the-domain-with-github-recommended) (recommended)
3. [Point the domain at GitHub](#3-point-the-domain-at-github) with DNS records
4. [Tell your fork](#4-tell-your-fork) the domain, and turn on HTTPS
5. [Run Publish menu again](#5-run-publish-menu-again)

## 1. Choose the address

| Kind | Example | Recommended |
|------|---------|-------------|
| **Subdomain** | `menu.your-venue.com` | Yes. Easy to set up, and your main website keeps working |
| **Apex** (the bare domain) | `your-venue.com` | Only if the domain is just for the menu |

## 2. Verify the domain with GitHub (recommended)

This stops anyone else from using your domain on GitHub Pages.

1. On GitHub, click your profile picture → **Settings** → **Pages** (in the left menu, under "Code, planning, and automation"). This is your account's settings, not your fork's.
2. Click **Add a domain**, type your domain (`your-venue.com`, without `menu.`), and click **Add domain**.
3. GitHub shows a **TXT record**. At your domain provider, add a DNS record of type `TXT` with exactly that name and value.
4. Back on GitHub, click **Verify**. If it fails, wait 10 minutes and try again: DNS changes take time.

If your fork belongs to an organisation, do this in the organisation's settings instead (**Your organizations** → the organisation → **Settings** → **Pages**).

## 3. Point the domain at GitHub

At your domain provider, add DNS records. Use your GitHub user name (or organisation name) in lower case, **without** the repository name.

**For a subdomain** such as `menu.your-venue.com`, add one record:

| Type | Name | Value |
|------|------|-------|
| `CNAME` | `menu` | `<your-user-name>.github.io` |

**For an apex domain** such as `your-venue.com`, add these records:

| Type | Name | Value |
|------|------|-------|
| `A` | `@` | `185.199.108.153` |
| `A` | `@` | `185.199.109.153` |
| `A` | `@` | `185.199.110.153` |
| `A` | `@` | `185.199.111.153` |
| `AAAA` | `@` | `2606:50c0:8000::153` |
| `AAAA` | `@` | `2606:50c0:8001::153` |
| `AAAA` | `@` | `2606:50c0:8002::153` |
| `AAAA` | `@` | `2606:50c0:8003::153` |

With an apex domain, also add `CNAME` `www` → `<your-user-name>.github.io`. GitHub then sends visitors of `www.your-venue.com` to your menu as well.

Things to watch:

- **Remove any other `A`, `AAAA` or `CNAME` records with the same name first**, such as a parking page your provider added.
- Some providers write the name as the full domain (`menu.your-venue.com`) instead of `menu`; follow what their form expects.
- **Cloudflare:** set these records to **DNS only** (grey cloud), not **Proxied** (orange cloud). Otherwise GitHub cannot issue the HTTPS certificate.

## 4. Tell your fork

1. In your fork, go to **Settings → Pages**.
2. Under **Custom domain**, type the address (e.g. `menu.your-venue.com`) and click **Save**.
3. Wait for the DNS check to pass. It can take from a few minutes up to a day.
4. Tick **Enforce HTTPS** once it becomes available. The certificate can take up to an hour after the DNS check passes, occasionally longer.

You do not need to add a `CNAME` file to the repository: with GitHub Actions publishing, the setting in **Settings → Pages** is all GitHub uses.

## 5. Run Publish menu again

Go to **Actions → Publish menu → Run workflow** once. The build reads the new address from your Pages settings and uses it in the menu's links for search engines and link previews.

Your menu is now at the new address. The old `github.io` address forwards to it, so nothing breaks, including QR codes you already printed.

## Make the QR code

Open the editor at your new address followed by `edit/` (for example `https://menu.your-venue.com/edit/`) and go to **Export & QR**. The editor fills in your new address; check it under **Your menu's address**, then download the code. See [Your QR code](qr-code.md).

## If it does not work

- **"DNS check unsuccessful"**: the records are not visible yet, or one is wrong. Check the spelling and that the `CNAME` value is `<your-user-name>.github.io` without the repository name. Wait an hour, then click **Remove** and **Save** on the custom domain to check again.
- **"Domain's DNS record could not be retrieved"** or the check never passes with Cloudflare: switch the records to **DNS only**.
- **The page shows a certificate warning**: HTTPS is still being set up. Wait up to an hour, then tick **Enforce HTTPS**. If **Enforce HTTPS** stays greyed out for more than a day, remove the custom domain, save, and add it again.
- **The menu shows a 404 page**: make sure the custom domain is saved under **Settings → Pages** of the same repository, and that a **Publish menu** run has succeeded since.
- **Links shared on social media still show the `github.io` address**: run **Publish menu** once more (step 5).
