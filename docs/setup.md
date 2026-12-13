# Set up your own menu

This guide takes you from nothing to your menu live on the internet, at an address of your own, in about 30 minutes. Everything happens in your browser: no terminal, no code, no software to install.

**You need:** a free GitHub account (create one at [github.com/signup](https://github.com/signup) if you do not have one) and your menu: items, prices and, if you like, photos.

**It costs nothing.** GitHub Pages hosts the site for free. If you want your own domain, such as `menu.your-venue.com`, you only pay your domain provider for the domain.

## The steps at a glance

| | Step | Where | Time |
|---|------|-------|------|
| 1 | [Build your menu](#1-build-your-menu) | The editor on the project's site | 10–60 min |
| 2 | [Export it as `menu.zip`](#2-export-menuzip) | The editor | 1 min |
| 3 | [Fork the project](#3-fork-the-project) | GitHub | 2 min |
| 4 | [Upload `menu.zip` to your fork](#4-upload-menuzip-to-your-fork) | GitHub, your fork | 2 min |
| 5 | [Turn on GitHub Pages](#5-turn-on-github-pages) | GitHub, your fork's settings | 1 min |
| 6 | [Run the Publish menu workflow](#6-run-the-publish-menu-workflow) | GitHub, your fork's Actions tab | 3 min |
| 7 | [Check your site](#7-check-your-site) | Your new address | 1 min |
| 8 | [Use your own domain](#8-optional-use-your-own-domain) (optional) | Your domain provider and GitHub | 15 min, then waiting for DNS |
| 9 | [Print the QR code](#9-print-the-qr-code) | The editor | 5 min |

Steps 1 and 2 need no account, so you can build and try your menu before deciding to set anything up.

## 1. Build your menu

1. Open the editor on the project's site: **<https://antekonjevic.github.io/bring-your-own-menu/edit/>**
2. Choose how to start:
   - **Start from scratch** and fill in the forms,
   - start from one of the **examples** and change it, or
   - **Open…** a spreadsheet saved as CSV, a `menu.json`, or a `menu.zip` you exported before.
3. Work through the parts on the left: **Venue**, **Sections & items**, **Translations** (if you have more than one language) and **Style**. The preview on the right shows exactly what guests will see on a phone.

Your work is saved in this browser as you go. Nothing is sent anywhere: the menu stays on your computer until you upload it in step 4. Because the draft lives in this one browser, finish the menu in the same browser and on the same device, and do not use a private window.

Everything the editor can do (photos, several languages, prices in several sizes, allergens, importing a spreadsheet) is described in [Publishing and updating](publishing.md#build-the-menu).

## 2. Export `menu.zip`

1. In the editor, open **Export & QR**.
2. Click **Export menu.zip**. If the button is greyed out, the list above it says what to fix first (each problem is also marked next to its field).
3. Read the reminder that everything in the menu will be public, then click **Export menu.zip** in it.

Your browser saves `menu.zip` to your downloads. This one file is your whole menu: texts, prices, photos and style. Keep it: it is also your backup.

## 3. Fork the project

A fork is your own copy of the project on GitHub. It holds your menu and builds your site.

1. Sign in to GitHub and open the project: **<https://github.com/antekonjevic/bring-your-own-menu>**
2. Click **Fork** (top right).
3. Under **Repository name**, choose the name of your site. It becomes part of your address: `bar-luna` gives `https://<your-user-name>.github.io/bar-luna/`. Use lower-case letters, numbers and dashes.
4. Leave **Copy the `main` branch only** ticked and click **Create fork**.

You now have your own copy at `github.com/<your-user-name>/<repository-name>`. **All the following steps happen in your fork**, not in the original project. Check the name at the top left of the page whenever you are unsure.

> One GitHub account can fork a repository only once. For a second venue, create a free GitHub organisation (your profile picture → **Your organizations** → **New organization**) and fork into it.

## 4. Upload `menu.zip` to your fork

1. In your fork, click the **menu** folder. It holds one file, `README.md`.
2. Click **Add file → Upload files**.
3. Drag `menu.zip` from your downloads onto the page, or click **choose your files** and pick it.
4. Leave **Commit directly to the `main` branch** selected and click **Commit changes**.

The `menu` folder now shows `menu.zip` next to `README.md`. If your browser named the file `menu (1).zip`, that is fine: do not rename it.

> The file must be inside the `menu` folder. If you uploaded it to the top of the repository by mistake, open it there, delete it (**⋯ → Delete file**), and upload it again from inside `menu`.

## 5. Turn on GitHub Pages

1. In your fork, click **Settings** (the gear, in the tabs at the top).
2. In the left menu, click **Pages**.
3. Under **Build and deployment** → **Source**, choose **GitHub Actions**.

There is nothing to save: the choice applies immediately. Do not choose **Deploy from a branch**: it would publish the project's files, not your menu.

## 6. Run the Publish menu workflow

The **Publish menu** workflow checks your `menu.zip`, builds the site from it and puts it live. It never runs by itself: you start it every time you want a new upload to go live.

1. In your fork, click the **Actions** tab.
2. The first time, GitHub keeps workflows off in a fork: click **I understand my workflows, go ahead and enable them**.
3. In the list on the left, click **Publish menu**.
4. Click **Run workflow** (on the right, above the list of runs). Leave the branch on `main` and click the green **Run workflow** button.
5. After a few seconds a run appears in the list. Wait about two minutes, refreshing the page now and then.

When the run has a **green tick**, your menu is live. Click the run to see its summary: it says **Your menu was published**, names the file it used, and shows your site's address under **deploy**.

If it has a **red cross**, click it: the summary says what went wrong and what to do. Nothing was published, so nothing is broken. The most common causes are in [Troubleshooting](troubleshooting.md#the-actions-run-has-a-red-cross); for example, if step 5 was skipped, the run stops at **Read the Pages settings**.

## 7. Check your site

Open `https://<your-user-name>.github.io/<repository-name>/`, for example `https://bar-luna-owner.github.io/bar-luna/`. You see your menu. Check it on your phone too.

From now on, **use the editor on your own site**: the same address followed by `edit/`, for example `https://bar-luna-owner.github.io/bar-luna/edit/`. Bookmark it. It opens your published menu, so you can change it from any browser or device, and its export panel links straight to your fork's upload page and workflow.

## 8. (Optional) Use your own domain

Your menu already works at its `github.io` address. To show it at an address such as `menu.your-venue.com` instead, follow [Using your own domain](custom-domain.md). In short: add a DNS record at your domain provider, type the domain in your fork's **Settings → Pages → Custom domain**, tick **Enforce HTTPS**, and run **Publish menu** once more.

Do this **before printing QR codes**, so the codes hold the final address.

## 9. Print the QR code

In the editor, open **Export & QR**. Under **Your menu's address**, check the address (type your own domain if you set one up), then download the code as SVG (for print) or PNG. See [Your QR code](qr-code.md) for sizes and testing.

## Changing the menu later

1. Open the editor on your site (`…/edit/`). It opens your published menu.
2. Make your changes.
3. Export `menu.zip`, upload it to the `menu` folder of your fork as in [step 4](#4-upload-menuzip-to-your-fork) (it replaces the old file), and run **Publish menu** as in [step 6](#6-run-the-publish-menu-workflow).

More in [Publishing and updating](publishing.md#update-the-menu-later). To get new features and fixes from the project, see [Upgrading](upgrading.md).

If a step did not work, see [Troubleshooting](troubleshooting.md).
