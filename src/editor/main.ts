import { createApp } from 'vue';
import { fonts } from '../core/catalog';
import { fontFaceCss } from '../core/theme';
import App from './App.vue';
import { draft, loadDraft, replaceDraft } from './draft';
import './editor.css';
import { fetchPublished } from './lib/io';

// Font samples in the style gallery use the real fonts.
const fontUrls = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../fonts/*.woff2', { eager: true, query: '?url', import: 'default' })).map(
    ([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url],
  ),
);
const style = document.createElement('style');
style.textContent = fontFaceCss(Object.keys(fonts), (file) => fontUrls[file] ?? '');
document.head.append(style);

createApp(App).mount('#app');

async function start() {
  let hasDraft = false;
  try {
    hasDraft = await loadDraft();
  } catch (error) {
    console.warn('Could not read the saved draft', error);
  }
  try {
    const head = await fetch('../menu.zip', { method: 'HEAD', cache: 'no-cache' });
    draft.publishedAvailable = head.ok && (head.headers.get('content-type') ?? '').includes('zip');
  } catch {
    draft.publishedAvailable = false;
  }
  // First visit on a site with a published menu: open that menu.
  if (!hasDraft && draft.publishedAvailable) {
    try {
      const published = await fetchPublished();
      if (published) await replaceDraft(published.doc, published.files);
    } catch (error) {
      console.warn('Could not open the published menu', error);
    }
  }
  draft.ready = true;
}
void start();
