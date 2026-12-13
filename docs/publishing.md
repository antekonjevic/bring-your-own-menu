# Publishing and updating your menu

## Build the menu

Open the editor. Before your first publish, use the one on the project's site, <https://antekonjevic.github.io/bring-your-own-menu/edit/> (see [Set up your own menu](setup.md)). Once your menu is live, use the one on your own site: your address followed by `edit/`. Both are the same editor. You can:

- **Start from scratch**, or from one of the examples, and fill in the forms.
- **Import a file**: a `menu.zip` you exported before, a `menu.json`, or a spreadsheet saved as CSV (see [Importing a spreadsheet](#importing-a-spreadsheet)).

The editor has five parts:

| Part | What you do there |
|------|-------------------|
| **Venue** | Name, tagline, logo, address, opening hours, phone, Wi-Fi, languages, currency, footer, pausing the menu |
| **Sections & items** | The parts of your menu (Starters, Wine…) and the items in them: names, descriptions, prices, photos, allergens and tags. Use the arrows to reorder |
| **Translations** | Every text next to its translation, one language at a time. Missing translations are highlighted |
| **Style** | Pick a style and a layout, add your brand colour and fonts, fine-tune details |
| **Export & QR** | Export the menu file, download the QR code |

The preview on the right shows what guests see on a phone. It uses the same design as the published menu.

Your work is saved in this browser automatically. It is not on the internet until you publish it, and it is not on your other devices. Clearing your browser's data deletes the draft, so export when you finish a session: the exported file is a complete backup.

### Photos

Add a photo with **Add photo** on an item. Any common photo format works; the editor resizes and compresses it for you, so a photo straight from a phone is fine. Photos are optional: the **List** layout shows none, and in the other layouts you can choose what items without a photo look like (**Style → Items without a photo**).

The whole menu can be up to 20 MB, which is roughly 200 photos.

### Languages

Add languages under **Venue → Languages**. Then choose the language to edit in the **Editing** menu at the top (or click the language badge next to any field to step to the next one), or work through one language at a time under **Translations**, where each text sits next to its translation and missing ones are highlighted. A name that is the same in every language (such as a wine called "Plavac Mali") only needs to be typed once.

Guests see a row of language pills at the top of the menu. With more than four languages this becomes a dropdown listing the full language names, which works without JavaScript.

## Publish

Publishing is three things: export, upload, run the workflow. (The first time, also do the one-off setup in [Set up your own menu](setup.md): fork the project and turn on GitHub Pages.)

1. In the editor, open **Export & QR** and click **Export menu.zip**. If the button is greyed out, the list above it says what to fix first.
2. On GitHub, open your fork and click the **menu** folder.
3. Click **Add file → Upload files**.
4. Drag `menu.zip` onto the page (or click **choose your files**).
5. Click **Commit changes**.
6. Open the **Actions** tab, click **Publish menu** on the left, then **Run workflow** → **Run workflow**.

After about two minutes the run gets a green tick and your menu is live. Uploading alone changes nothing on the site: the menu goes live when you run the workflow. On your own site, the editor's export panel links straight to the upload page and to the workflow.

If the run gets a **red cross**, the file had a problem. Your previous menu is still live. Click the run to see what to fix, fix it in the editor, export again, upload the new file and run the workflow again.

## Update the menu later

1. Open the editor. It opens your published menu (or your unfinished draft, if you have one in this browser: use **Open… → The published menu** to start from what is live).
2. Make your changes.
3. Export, upload and run **Publish menu**, exactly as above. Uploading a file called `menu.zip` replaces the old one.

If your browser saved the export as `menu (1).zip`, upload it anyway: the site always uses the most recently exported file in the `menu` folder. You can delete older files there whenever you like.

New guests see the change as soon as the run is green. Guests who opened the menu in the last 10 minutes may see the old version until their browser's copy expires.

## Pause the menu

For a seasonal closure, tick **Venue → Status → Pause the menu**, then export, upload and run **Publish menu**. Guests who scan the QR code see "The menu is temporarily unavailable" with your name and details. Untick it and publish again to bring the menu back.

## Importing a spreadsheet

Download the template with **Open… → Download the CSV template**. It has these columns:

| Column | What goes in it |
|--------|-----------------|
| `section` | The section the item belongs to, e.g. `Wine` |
| `name` | The item's name |
| `description` | Optional |
| `price` | A number, e.g. `6.50` (or `6,50`) |
| `price label` | Optional size, e.g. `0.5 l`. For several sizes, repeat the row with another label and price |
| `allergens` | Optional, separated by `;`, e.g. `gluten; milk`. Names in English, Croatian, German or Italian work |
| `tags` | Optional: `vegan`, `vegetarian`, `gluten-free`, `spicy`, `new`, `signature` |

One file holds one language: the one selected in **Editing** when you import. Save the spreadsheet as CSV (in Excel: **File → Save As → CSV**). If a row has a problem, the editor lists it and imports nothing, so you can fix the file and try again.

## Everything is public

Your repository is public, and so is everything in the menu file: texts, photos and the Wi-Fi password if you add one. Old versions of the menu stay visible in the repository's history even after you upload a new one. The editor reminds you of this when you export.
