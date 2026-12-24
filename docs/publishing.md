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
| **Translations** | Every text next to its translation, one language at a time. Missing translations are highlighted; **Show only missing** hides the rest |
| **Style** | Pick a style and a layout, add your brand colour and fonts, fine-tune details |
| **Export & QR** | Type your menu's address, export the website, download the QR code |

The preview on the right shows what guests see on a phone. It uses the same design as the published menu.

Your work is saved in this browser automatically. It is not on the internet until you put it online, and it is not on your other devices. Clearing your browser's data deletes the draft, and a browser can also clear one that has not been opened for a while. So export when you finish a session: the exported file is a complete backup, and **Open… → Import a file** opens it again.

You can edit the menu in one tab at a time. If you open the editor in a second tab, it offers to continue there: the first tab saves its work and stops.

### Prices

Type a price the way you write it: `6.50` or `6,50`, and `1200`, `1.200` or `1,200` for larger amounts. When you leave the field, it shows the amount the editor understood, such as `1200.00`. Check it there. If the editor cannot be sure what a price means, it says so next to the field, and you cannot export until it is corrected.

### Photos

Add a photo with **Add photo** on an item. Any common photo format works; the editor resizes and compresses it for you, so a photo straight from a phone is fine. Photos are optional: the **List** layout shows none, and in the other layouts you can choose what items without a photo look like (**Style → Items without a photo**).

The whole menu can be up to 20 MB, which is roughly 200 photos.

### Languages

Add languages under **Venue → Languages**. Then choose the language to edit in the **Editing** menu at the top (or click the language badge next to any field to step to the next one), or work through one language at a time under **Translations**, where each text sits next to its translation and missing ones are highlighted. A name that is the same in every language (such as a wine called "Plavac Mali") only needs to be typed once.

The default language is set under **Venue → Languages**. When you change it, your texts keep the language they were written in, and the editor tells you how many still need a version in the new default. Removing a language deletes its texts, so the editor asks first.

Guests see a row of language pills at the top of the menu. With more than four languages this becomes a dropdown listing the full language names, which works without JavaScript.

## Publish

Publishing is two things: export the website, and put it on your web hosting.

1. In the editor, open **Export & QR**. Under **Your menu's address**, check the address guests will use.
2. Click **Export website**. If the button is greyed out, the list above it says what to fix first. You get `menu-site.zip`.
3. Upload it to your web hosting. [Putting your menu online](hosting.md) has the steps for the common kinds of hosting.

The menu is live as soon as the files are on the host. Exporting alone changes nothing for guests: the file is on your computer until you upload it.

The editor checks the menu before it exports, so a menu with a problem (a missing name, a price that is not a number) never reaches your guests: the export button stays greyed out until it is fixed.

## Update the menu later

1. Open the editor. In the browser you used before, your menu is usually still there. If it is not, or in another browser or on another device, use **Open… → Import a file** and pick your last `menu-site.zip`.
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
| `price` | A number, e.g. `6.50` or `6,50`. `1.200`, `1.200,00` and `1,200.00` all mean one thousand two hundred. A currency next to it (`€`, `EUR`, `kn`, `Ft`, `RSD`, `KM`…) is fine, but amounts are never converted: the menu shows the currency set under **Venue** |
| `price label` | Optional size, e.g. `0.5 l`. For several sizes, repeat the row with the same section and name, and another label and price. The allergens and tags of all these rows are put together |
| `allergens` | Optional, separated by `;`, e.g. `gluten; milk`. The names can be in any language the menu has its own labels for, such as English, Croatian, German, Italian, French or Spanish |
| `tags` | Optional: `vegan`, `vegetarian`, `gluten-free`, `spicy`, `new`, `signature` |

One file holds one language: the one selected in **Editing** when you import.

Save the spreadsheet as CSV in the way that keeps letters such as č, đ and ß:

- **Excel**: **File → Save As**, then choose **CSV UTF-8 (Comma delimited)**. Do not choose the plain "CSV (Comma delimited)".
- **Numbers**: **File → Export To → CSV**, and under **Advanced Options** choose the text encoding **Unicode (UTF-8)**.
- **Google Sheets**: **File → Download → Comma Separated Values (.csv)**.

If Excel shows the whole template in one column, open it with **Data → From Text/CSV** instead.

The editor also reads files that use semicolons or tabs between the columns, and Excel's "Unicode Text". If a file does not say how its letters are stored, as with Excel's plain CSV, the editor shows you some words from it and asks if the letters are right. Look closely: only you can tell. If they are wrong, save the file again as above.

If a row has a problem, the editor names the row and imports nothing, so you can fix the file and try again. It never guesses a price: one it cannot read for certain, such as `1.20,50` or `6 50`, counts as a problem. After the import, read the notes, if there are any: they say what was left out or needs a check. Always check the prices and allergens before you export.

## Everything is public

Everything in the exported website can be read by anyone who has its address: texts, photos and the Wi-Fi password if you add one. That includes the file `menu.json`, which holds the same content in the form the editor reads. Put nothing in the menu that you would not print on it.
