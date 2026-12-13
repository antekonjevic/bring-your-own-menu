# Troubleshooting

## The Actions run has a red cross

Click the run in the **Actions** tab. The summary at the top says what happened.

**"Your menu was not published"**: the uploaded file has a problem. **Your previous menu is still live.** The summary lists each problem and where it is, for example:

> Section 2 “Wine” › item 3 “Rosé” › price 1 › amount: should be a number, such as 6.5.

Fix it in the editor (it shows the same problems next to the fields), export again, upload the new file and run **Publish menu** again. Common causes:

| Message | What to do |
|---------|------------|
| "This file is not a zip file" | Upload the `menu.zip` exported from the editor, not a `menu.json` or a spreadsheet |
| "The bundle has no menu.json" | The file was not made by the editor. Export again |
| "…was made with a newer version of Bring Your Own Menu…" | You built the menu with a newer editor than your site runs. Click **Sync fork** ([Upgrading](upgrading.md)); the menu publishes with the update |
| "refers to …, which is not in the bundle" | A photo is missing. Remove and re-add it in the editor, then export again |
| "is more than the limit" | The file is too large. Remove some photos |

**"Get Pages site failed"** or **"Not Found"** in the *Read the Pages settings* step: Pages is not turned on, or not set to deploy from GitHub Actions. Go to **Settings → Pages → Source** and choose **GitHub Actions**, then run the workflow again (**Actions → Publish menu → Run workflow**).

**The deploy step fails with "environment protection rules"**: in **Settings → Environments → github-pages**, make sure `main` is allowed to deploy (it is by default).

## Nothing happens after uploading

- **That is expected**: uploading only stores the file. The site changes when you run the workflow: **Actions → Publish menu → Run workflow**.
- **The Actions tab shows "Workflows aren't being run on this forked repository"**: Actions are off in your fork. Click **I understand my workflows, go ahead and enable them**, then run **Publish menu**.
- **There is no Run workflow button**: click **Publish menu** in the list on the left first; the button is on the right, above the runs. If you still do not see it, check that you are in your fork (your user name at the top left), not in the original project, and that you are signed in.
- **The run used the welcome screen, not your menu** (its summary says "No menu published yet"): the file is not in the `menu` folder, or it is not a `.zip`. It must be inside the `menu` folder, next to its README. Delete the misplaced copy, upload it again into `menu` and run the workflow again.

## The site still shows the old menu

- Check that you ran **Publish menu** after uploading, and wait for that run to get a green tick (about two minutes).
- Guests who opened the menu recently may see the old version for up to 10 minutes; GitHub Pages lets browsers keep a copy for that long. Reload the page, or open it in a private window, to check.
- If the `menu` folder has several files, the site uses the one exported most recently from the editor. The run summary names the file it used.

## The site shows a 404 page

- Check the address: it is `https://<your-user-name>.github.io/<repository-name>/` with a slash at the end, and the repository name exactly as it is on GitHub.
- Make sure at least one **Publish menu** run has succeeded, and that **Settings → Pages → Source** is **GitHub Actions**.
- With your own domain, see [Custom domain](custom-domain.md#if-it-does-not-work).

## The editor

- **My draft is gone**: drafts live in one browser on one device. A different browser, a private window or clearing browser data starts empty. Use **Open… → The published menu** to continue from what is live, or import your last exported `menu.zip`.
- **A photo will not upload**: phones sometimes save photos as HEIC, which some browsers cannot read. Export or share the photo as JPEG and try again.
- **Export is greyed out**: the list above the button says what to fix. Each problem is also shown next to its field.
- **"Could not save in this browser"**: the browser refuses to store the draft (common in private windows). Use a normal window, and export before closing.

## Still stuck?

[Ask for help](https://github.com/antekonjevic/bring-your-own-menu/issues/new/choose) on the project's GitHub page: choose **Help with setup** and fill in the form. Include the address of your site and a screenshot of the failed run's summary. Do not share passwords, and remember that everything you post there is public.
