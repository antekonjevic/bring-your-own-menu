# Getting new features and fixes

Your site runs the version of the code your fork had when you created it. When this project releases fixes or new features, you choose when to take them.

## Update

1. Open your fork on GitHub. If there is something new, you see "This branch is N commits behind".
2. Click **Sync fork**, then **Update branch**.

3. Open the **Actions** tab, click **Publish menu**, then **Run workflow**.

That's all. The site is rebuilt with the new code and your existing menu, and is live again in about two minutes. Until you run the workflow, your site keeps running the previous version, so you choose when the update goes live.

## Why this is safe

- **Your menu is never touched.** Updates change everything except your `menu` folder, and your menu file lives only there. That is why Sync fork never reports a conflict.
- **Old menus keep working.** Every menu file records its format version, and new code always reads menus made by older versions. You do not need to export again after an update.
- **The project's main branch is always ready to use**, because every fork syncs straight from it.

## After updating

- Open the editor once: it may offer new options (new styles, layouts or settings). Existing menus keep looking the same unless you change them.
- If the Actions run fails after a sync, open the run and read the summary. If it is about your menu, fix it in the editor and upload again; your previous site stays live meanwhile. If it looks like a problem with the code, report it to the project.

## If Sync fork shows a conflict

This only happens if files outside the `menu` folder were changed in your fork. The simplest fix:

1. In the editor, use **Open… → The published menu**, then **Export** to get a fresh `menu.zip` as a backup.
2. On GitHub, click **Sync fork → Discard N commits**. This makes your fork an exact copy of the project again, **including removing your menu file**.
3. Upload the `menu.zip` from step 1 into the `menu` folder again, and run **Publish menu**.

When in doubt, ask for help in the project's issues before discarding anything.
