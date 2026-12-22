# Publishing and updating your menu

## Build the menu

Open the editor on the project's site: <https://bring-your-own-menu.konjevicante.com/edit/> (see [Set up your own menu](setup.md)). You can:

- **Start from scratch**, or from one of the examples, and fill in the forms.
- **Import a file**: a `menu-site.zip` you exported before, a `menu.json`, or a spreadsheet saved as CSV (see [Importing a spreadsheet](#importing-a-spreadsheet)).

The editor has five parts:

| Part | What you do there |
|------|-------------------|
| **Venue** | Name, tagline, logo, address, opening hours, phone, Wi-Fi, languages, currency, footer, pausing the menu |
| **Sections & items** | The parts of your menu (Starters, Wine…) and the items in them: names, descriptions, prices, photos, allergens and tags. Use the arrows to reorder |
| **Translations** | Every text next to its translation, one language at a time. Missing translations are highlighted |
| **Style** | Pick a style and a layout, add your brand colour and fonts, fine-tune details |
| **Export & QR** | Type your menu's address, export the website, download the QR code |

The preview on the right shows what guests see on a phone. It uses the same design as the published menu.

Your work is saved in this browser automatically. It is not on the internet until you put it online, and it is not on your other devices. Clearing your browser's data deletes the draft, so export when you finish a session: the exported file is a complete backup, and **Open… → Import a file** opens it again.

### Photos

Add a photo with **Add photo** on an item. Any common photo format works; the editor resizes and compresses it for you, so a photo straight from a phone is fine. Photos are optional: the **List** layout shows none, and in the other layouts you can choose what items without a photo look like (**Style → Items without a photo**).

The whole menu can be up to 20 MB, which is roughly 200 photos.

### Languages

Add languages under **Venue → Languages**. Then choose the language to edit in the **Editing** menu at the top (or click the language badge next to any field to step to the next one), or work through one language at a time under **Translations**, where each text sits next to its translation and missing ones are highlighted. A name that is the same in every language (such as a wine called "Plavac Mali") only needs to be typed once.

Guests see a row of language pills at the top of the menu. With more than four languages this becomes a dropdown listing the full language names, which works without JavaScript.

## Publish

Publishing is two things: export the website, and put it on your web hosting.

1. In the editor, open **Export & QR**. Under **Your menu's address**, check the address guests will use.
2. Click **Export website**. If the button is greyed out, the list above it says what to fix first. You get `menu-site.zip`.
3. Upload it to your web hosting. [Putting your menu online](hosting.md) has the steps for the common kinds of hosting.

The menu is live as soon as the files are on the host. Exporting alone changes nothing for guests: the file is on your computer until you upload it.

The editor checks the menu before it exports, so a menu with a problem (a missing name, a price that is not a number) never reaches your guests: the export button stays greyed out until it is fixed.

## Update the menu later

1. Open the editor. In the browser you used before, your menu is still there. In another browser or on another device, use **Open… → Import a file** and pick your last `menu-site.zip`.
2. Make your changes.
3. Export and upload, exactly as above, putting the new files in place of the old ones.

Your address does not change, so the QR code keeps working. Guests who opened the menu a moment ago may see the old version for a short while; how long depends on your host.

Keep the newest `menu-site.zip` somewhere safe. If your browser saved it as `menu-site (1).zip`, that is fine: it is the name of the download, not of your site.

## Pause the menu

For a seasonal closure, tick **Venue → Status → Pause the menu**, then export and upload. Guests who scan the QR code see "The menu is temporarily unavailable" with your name and details. Untick it, export and upload again to bring the menu back.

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

Everything in the exported website can be read by anyone who has its address: texts, photos and the Wi-Fi password if you add one. That includes the file `menu.json`, which holds the same content in the form the editor reads. Put nothing in the menu that you would not print on it.
