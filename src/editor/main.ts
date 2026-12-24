import { createApp } from 'vue';
import { fonts } from '../core/catalog';
import { fontFaceCss } from '../core/theme';
import App from './App.vue';
import { startDraft } from './draft';
import './editor.css';
import { fontUrl } from './lib/fonts';
import { prepareExport } from './lib/io';

// Font samples in the style gallery use the real fonts.
const style = document.createElement('style');
style.textContent = fontFaceCss(Object.keys(fonts), fontUrl);
document.head.append(style);

createApp(App).mount('#app');
void startDraft();
prepareExport();
