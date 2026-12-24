# Troubleshooting

## The export button is greyed out

The list above the button says what to fix, and each problem is also shown next to its field, for example:

> Section 2 “Wine” › item 3 “Rosé” › price 1 › amount: should be a number, such as 6.5.

If it says the menu is too large, remove some photos: the whole website can be up to 20 MB.

## A file will not open in the editor

| Message | What to do |
|---------|------------|
| "This file is not a zip file" | Pick the `menu-site.zip` the editor exported, not a folder or another kind of file |
| "The zip file has no menu.json" | The file was not exported from the editor, or `menu.json` was removed from it. Use your last export |
| "…was made with a newer version of Bring Your Own Menu…" | You are using an older copy of the editor. Open the menu in the editor on the project's site, which is always the newest |
| "refers to …, which is not in the bundle" | A photo is missing from the file. Open your last complete export, or remove and re-add the photo |
| "is more than the limit" | The file is too large. Remove some photos |

A zip file you made yourself from the unzipped website also opens, as long as `menu.json` and the `assets` folder are in it.

## The menu is not showing

- **The address shows a list of files, a "not found" page or your host's placeholder**: `index.html` is not directly in the folder the address points to. Often the zip was extracted into an extra folder, so the menu ended up at `…/menu/menu-site/`. Move the files up one level, so `index.html`, `static` and `assets` sit directly in the menu's folder.
- **The text is there, but with no colours, fonts or photos**: only part of the website was uploaded. Upload everything from the zip, including the `static` and `assets` folders, and keep their names.
- **The logo is missing, the photos are there**: a few hosts do not serve SVG files as images. Replace the logo with a PNG in the editor (**Venue → Logo**), export and upload again.
- **The other languages show "not found"**: the language folders (`hr`, `de`…) were not uploaded. Upload the whole website again.
- **The browser warns that the site is not secure**: the host is not serving the address over HTTPS yet. Turn on HTTPS (or the SSL certificate) in your hosting settings; after adding a domain it can take up to a day.
- **It works on the venue's Wi-Fi but not on mobile data**, or the other way round: your domain's DNS change is still spreading. Wait a few hours and try again.

More about each kind of hosting is in [Putting your menu online](hosting.md).

## The site still shows the old menu

- Check that the new files are on the host: their dates in the host's File Manager or deploy list should be today's.
- Check that you uploaded them into the same folder as before, not next to it.
- Browsers and hosts keep copies of pages for a while. Reload the page, or open it in a private window, to check. Guests who opened the menu recently may see the old version until their browser's copy expires; how long that is depends on your host.

## The QR code opens the wrong page

The code holds exactly the address shown under **Export & QR → Address in the code**. Open that address yourself. If it is not your menu, correct **Your menu's address**, download the code again and reprint it. A code that is already printed cannot be changed, which is why the address is worth deciding first: see [Your QR code](qr-code.md).

## The editor

- **My draft is gone**: drafts live in one browser on one device. A different browser, a private window or clearing browser data starts empty, and a browser can clear a draft that has not been opened for a while. Use **Open… → Import a file** and pick your last `menu-site.zip` to continue from it. If you no longer have the file, download the menu's folder from your web hosting, zip it and import that.
- **A photo will not upload**: phones sometimes save photos as HEIC, which some browsers cannot read. Export or share the photo as JPEG and try again.
- **"Could not save in this browser"** or **"Not saved in this browser"**: the browser refuses to store the draft (common in private windows, or when the device is full). Export before closing, then use a normal window or free some space.
- **"Your menu is open in another tab"**: the editor works in one tab at a time, so that two tabs cannot overwrite each other. Go back to the other tab, or choose **Continue here**.
- **"Which version do you want to keep?"**: two tabs had different changes, and one could not save in time. Choose the version to keep; the other one is dropped.

## Still stuck?

[Ask for help](https://github.com/antekonjevic/bring-your-own-menu/issues/new/choose) on the project's GitHub page: choose **Help with setup** and fill in the form. Include your menu's address and what you see there. Questions about a hosting account itself (signing in, billing, domains) are best asked of the host's own support. Do not share passwords, and remember that everything you post there is public.
