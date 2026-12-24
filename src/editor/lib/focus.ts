// Keeps keyboard and screen reader users where they were when the button they pressed moves or goes away.
import { nextTick } from 'vue';

/** Focuses the first element that matches one of the selectors, tried in this order, once the page is up to date. */
export async function focusLater(...selectors: string[]): Promise<void> {
  await nextTick();
  for (const selector of selectors) {
    const element = document.querySelector<HTMLElement>(selector);
    if (element) return element.focus();
  }
}

/** After a row moved: the same button, or the opposite one when the row is now first or last. */
export async function keepFocus(event: Event): Promise<void> {
  const button = event.currentTarget as HTMLButtonElement;
  await nextTick();
  (button.disabled ? button.parentElement?.querySelector<HTMLElement>('button:not(:disabled)') : button)?.focus();
}
