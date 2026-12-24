// The export loads part of the editor's code only when it is needed. After a
// new version of the editor goes online, a tab that was open before may ask for
// a file that no longer exists. The draft must survive that.

import { menuJsonBytes, writeZip } from '../../core/bundle';
import { ask } from '../dialog';
import { allFiles, draft, plain, referencedPaths } from '../draft';

/** A file of the editor itself could not be loaded. */
export class EditorFileMissing extends Error {
  override name = 'EditorFileMissing';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The draft as a zip the editor opens again, made with code that is already loaded. */
export async function draftZip(): Promise<Uint8Array> {
  const files = new Map([['menu.json', menuJsonBytes(plain(draft.doc!))]]);
  const images = allFiles();
  for (const path of referencedPaths()) {
    const blob = images.get(path);
    if (blob) files.set(path, new Uint8Array(await blob.arrayBuffer()));
  }
  return writeZip(files);
}

/** Explains the failure, and gets the owner to a working editor with the same menu. */
export async function recoverEditor(download: (data: Uint8Array, name: string, type: string) => void): Promise<void> {
  const online = await fetch(location.href, { cache: 'no-store' }).then((r) => r.ok, () => false);
  if (!online) {
    await ask(
      'The website could not be exported',
      'Part of the editor could not be loaded. Check your internet connection, and try again. Your menu is not affected: keep this tab open.',
      [{ label: 'OK', value: 'ok', primary: true }],
    );
    return;
  }
  for (let i = 0; i < 20 && draft.saveState === 'saving'; i++) await sleep(100);
  const saved = draft.saveState === 'saved';
  const answer = await ask(
    'The editor needs to be reloaded',
    [
      'The export cannot start in this tab. This happens when a newer version of the editor is put online while the tab is open.',
      saved
        ? 'Your menu is saved in this browser. Reload the page, then export again.'
        : 'This browser could not save your menu, so do not reload yet. Download your menu first, reload the page, and open the file again with Open… › Import a file.',
    ],
    [
      { label: 'Cancel', value: 'cancel' },
      saved ? { label: 'Reload the editor', value: 'reload', primary: true } : { label: 'Download my menu', value: 'download', primary: true },
    ],
  );
  if (answer === 'reload') location.reload();
  if (answer === 'download') download(await draftZip(), 'menu-draft.zip', 'application/zip');
}
