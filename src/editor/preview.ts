// The editor's live preview: the same Menu component the build renders,
// mounted in its own document inside a phone-sized frame. The editor sends
// the draft with postMessage; photos arrive as blob: URLs.

import { computed, createApp, h, shallowRef } from 'vue';
import type { Menu } from '../core/schema';
import { fontFaceCss, resolveTheme, themeCss, usedFonts } from '../core/theme';
import MenuComponent from '../menu/Menu.vue';
import { layoutCss, menuCss } from '../menu/styles';
import { createView, type MenuView } from '../menu/view';

export interface PreviewMessage {
  type: 'render';
  menu: Menu;
  lang: string;
  assets: Record<string, string>;
}

const fontUrls = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../fonts/*.woff2', { eager: true, query: '?url', import: 'default' })).map(
    ([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url],
  ),
);

const baseStyle = document.createElement('style');
baseStyle.textContent = menuCss(Object.keys(layoutCss));
const themeStyle = document.createElement('style');
document.head.append(baseStyle, themeStyle);

const message = shallowRef<PreviewMessage | null>(null);
let lastGood: MenuView | null = null;

const view = computed<MenuView | null>(() => {
  const m = message.value;
  if (!m) return null;
  try {
    const lang = m.menu.settings.languages.includes(m.lang) ? m.lang : m.menu.settings.defaultLanguage;
    lastGood = createView(m.menu, {
      lang,
      assetUrl: (path) => m.assets[path] ?? '',
      languageHref: (code) => `#lang-${code}`,
    });
    const theme = resolveTheme(m.menu.theme);
    themeStyle.textContent = `${fontFaceCss(usedFonts(theme), (file) => fontUrls[file] ?? '')}\n${themeCss(theme)}`;
    document.documentElement.lang = lang;
    document.documentElement.dir = lastGood.dir;
  } catch (error) {
    // While a field is half-typed the menu can be incomplete: keep the last good render.
    console.warn('Preview skipped an incomplete menu', error);
  }
  return lastGood;
});

createApp({
  render: () =>
    view.value
      ? h(MenuComponent, { view: view.value })
      : h('p', { class: 'preview-empty' }, 'The preview appears here as you build the menu.'),
}).mount('#preview');

window.addEventListener('message', (event: MessageEvent<PreviewMessage>) => {
  if (event.origin !== location.origin || event.data?.type !== 'render') return;
  message.value = event.data;
});

// Language links switch the preview language instead of navigating.
document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest?.('a[href^="#lang-"]');
  if (!link) return;
  event.preventDefault();
  const lang = link.getAttribute('href')!.slice('#lang-'.length);
  window.parent.postMessage({ type: 'preview-lang', lang }, location.origin);
});

window.parent.postMessage({ type: 'preview-ready' }, location.origin);
