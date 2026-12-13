// One modal dialog for confirmations and messages.
import { reactive } from 'vue';

export interface DialogButton {
  label: string;
  value: string;
  primary?: boolean;
}

export const dialog = reactive({
  open: false,
  title: '',
  body: [] as string[],
  list: [] as string[],
  buttons: [] as DialogButton[],
  resolve: null as ((value: string) => void) | null,
});

export function ask(title: string, body: string | string[], buttons: DialogButton[], list: string[] = []): Promise<string> {
  dialog.resolve?.('cancel');
  return new Promise((resolve) => {
    Object.assign(dialog, { open: true, title, body: [body].flat(), list, buttons, resolve });
  });
}

export function tell(title: string, body: string | string[], list: string[] = []): Promise<string> {
  return ask(title, body, [{ label: 'OK', value: 'ok', primary: true }], list);
}

export function closeDialog(value: string): void {
  const resolve = dialog.resolve;
  Object.assign(dialog, { open: false, resolve: null });
  resolve?.(value);
}
