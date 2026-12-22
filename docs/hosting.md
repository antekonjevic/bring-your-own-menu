# Putting your menu online

The editor gives you one file, `menu-site.zip`. It is a finished website: a handful of pages, your photos, two or three fonts, one stylesheet and one small script. It needs no database, no PHP and no installation, so almost any web hosting can show it.

This project does not host menus. You choose the host, and the menu lives in your account there.

## What the host must do

- **Serve plain files.** Every ordinary web host does. It is often called "static hosting".
- **Use HTTPS.** The address must start with `https://`. Phones warn guests about sites without it, and the QR code from the editor always holds an `https://` address.
- **Allow a business website.** Read the host's terms, above all on a free plan: some free hosting is for personal or non-commercial sites only. GitHub Pages, for example, is not allowed to be used as free web hosting to run a business, so it is not the place for a venue's menu.

The menu works at the top of a domain (`menu.your-venue.com`) and equally in a folder (`your-venue.com/menu/`). Nothing in it has to be changed for either.

## Choose the address first

Guests reach the menu through the QR code, and the code holds one address. Decide on it before you print:

| Kind | Example | Good when |
|------|---------|-----------|
| **A folder on your website** | `your-venue.com/menu/` | Your venue already has a website. Nothing to set up with your domain |
| **A subdomain** | `menu.your-venue.com` | You own a domain and want the menu separate from the main website, or on another host |
| **The host's own address** | something like `bar-luna.example-host.app` | You have no domain. It works, but the address belongs to the host: if you move later, the QR codes must be reprinted |

Type the address in the editor under **Export & QR → Your menu's address**, then export. See [Your QR code](qr-code.md).

## What is in the file

```
menu-site.zip
├── index.html        the menu, in your main language
├── hr/index.html     one folder for each other language
├── static/           the stylesheet, the script and the fonts
├── assets/           your logo and photos
└── menu.json         your menu's content, which the editor reads when you open the file again
```

Wherever you put it, `index.html` must sit directly in the folder your address points to, with the other folders next to it. Upload everything, and keep the names as they are.

## A. Web hosting you already have

If your venue has a website, you most likely have a hosting account with a control panel (cPanel, Plesk or the host's own) and a **File Manager** in it. The steps are the same everywhere; the names differ a little.

1. Sign in to your hosting control panel and open the **File Manager**.
2. Open the folder your website is served from. It is usually called `public_html`, `www` or `htdocs`.
3. Create a folder for the menu, for example `menu`. Its name becomes part of the address: `your-venue.com/menu/`. (To put the menu at the top of a domain or subdomain instead, use that domain's own folder and skip this step.)
4. Open the new folder and **upload** `menu-site.zip` into it.
5. Select the uploaded file and choose **Extract** (or **Unzip**). Extract it into the same folder.
6. Check that `index.html` is now directly inside the folder, next to `static` and `assets`. You can delete the zip file from the host afterwards.

If your host has no File Manager, it gives you FTP or SFTP access instead: unzip `menu-site.zip` on your computer and upload everything inside it into the folder with an FTP program.

## B. A host where you upload in the browser

Several hosting services publish a website from a folder or zip file you drag into the browser, with no control panel to learn. Two examples follow. Their screens change over time, so follow what the host shows if it differs, and check their current terms and limits before you rely on them.

**Cloudflare Pages** takes the zip file as it is.

1. Create an account at Cloudflare and sign in to the dashboard.
2. Go to **Workers & Pages**, then **Create application → Get started → Drag and drop your files**.
3. Type a project name, drag `menu-site.zip` onto the page, and select **Deploy site**.
4. The menu is online at the address Cloudflare shows. To update it later, open the project and select **Create a new deployment**, then upload the new file.

**Netlify** takes a folder, not a zip file.

1. Unzip `menu-site.zip` on your computer, so you have a folder with `index.html` in it.
2. Open **<https://app.netlify.com/drop>** and drag that folder onto the page. Create an account when asked, so the site stays yours.
3. The menu is online at the address Netlify shows. To update it later, open the site's **Deploys** page and drag the new folder onto the drop area at the bottom of that page.

Both let you add your own domain in the project's settings; see [Use your own domain](#use-your-own-domain).

## C. Your own server

Copy the unzipped files into a folder your web server serves. No rewrite rules are needed. The server only has to answer a folder address with that folder's `index.html`, which is the default everywhere, and send the usual content types for `.html`, `.css`, `.js`, `.svg`, `.webp` and `.woff2`. The pages carry their own Content Security Policy in a `<meta>` tag, so no headers are required.

Developers can also render the folder from the zip on a server or in a script: see `npm run render` in the project's README.

## Use your own domain

For a **folder on your existing website** there is nothing to do: the menu is simply at `your-venue.com/menu/`.

For a **subdomain** such as `menu.your-venue.com` on a host from section B:

1. In the host's settings for your site, add the custom domain `menu.your-venue.com`. The host then shows the DNS record it needs, usually a `CNAME` record for `menu` pointing at an address of theirs.
2. At the company where you bought the domain (or wherever its DNS is managed), add exactly that record.
3. Wait for the host to confirm the domain and to issue the HTTPS certificate. This can take from a few minutes up to a day.
4. Open `https://menu.your-venue.com/` and check that it shows the menu, with no certificate warning.
5. In the editor, type the address under **Your menu's address**, export, and upload once more, so the pages carry the final address.

## Update the menu

Change the menu in the editor, click **Export website**, and put the new `menu-site.zip` where the old one went, replacing the old files. With a File Manager, delete the old files in the menu's folder first and then upload and extract the new zip, so no removed photo is left behind.

The address stays the same, so the QR code keeps working. Guests who opened the menu a moment ago may see the old version for a short while; how long depends on your host.

## If it does not work

See [Troubleshooting](troubleshooting.md#the-menu-is-not-showing).
