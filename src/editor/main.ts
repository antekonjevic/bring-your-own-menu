import { createApp } from 'vue';
import { fonts } from '../core/catalog';
import { fontFaceCss } from '../core/theme';
import App from './App.vue';
import { draft, loadDraft } from './draft';
import './editor.css';
import { fontUrl } from './lib/fonts';

// Font samples in the style gallery use the real fonts.
const style = document.createElement('style');
style.textContent = fontFaceCss(Object.keys(fonts), fontUrl);
document.head.append(style);

createApp(App).mount('#app');

async function start() {
  try {
    await loadDraft();
  } catch (error) {
    console.warn('Could not read the saved draft', error);
  }
  draft.ready = true;
}
void start();
