// One tab edits the draft at a time. A lock says which one (the browser frees
// it when the tab closes or crashes), and messages ask that tab to save and let
// go. Without either of them, the check in db.ts still refuses to overwrite.

const NAME = 'bring-your-own-menu';
type Message = { kind: 'hello' | 'here' | 'take' } | ({ kind: 'given' } & Left);
/** What the tab that let go could not save: its text, and images it was still processing. */
export interface Left {
  unsaved: boolean;
  images?: boolean;
}

let channel: BroadcastChannel | undefined;
let holding = false;
let free: (() => void) | undefined;
let whenLost = () => {};
const heard = new Set<(message: Message) => void>();

export const isHolding = () => holding;

/** `take`: another tab wants to continue; answer with letGo(). `lost`: another tab already has. */
export function watchTabs(on: { take: () => void; lost: () => void }): void {
  whenLost = on.lost;
  try {
    channel = new BroadcastChannel(NAME);
  } catch {
    return; // Not in this browser, or blocked with the rest of its storage.
  }
  channel.onmessage = (event: MessageEvent<Message>) => {
    const message = event.data;
    if (holding && message.kind === 'hello') send({ kind: 'here' });
    if (holding && message.kind === 'take') on.take();
    for (const listener of heard) listener(message);
  };
}

const send = (message: Message) => channel?.postMessage(message);

/** Sends a message and waits for the answer, but not for long: the other tab may be gone or stuck. */
function askTabs(message: Message, answer: 'here' | 'given', ms: number): Promise<Message | undefined> {
  if (!channel) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const done = (m?: Message) => {
      clearTimeout(timer);
      heard.delete(listener);
      resolve(m);
    };
    const listener = (m: Message) => void (m.kind === answer && done(m));
    const timer = setTimeout(done, ms);
    heard.add(listener);
    send(message);
  });
}

function lock(options: LockOptions): Promise<'held' | 'busy' | 'unsupported'> {
  return new Promise((resolve) => {
    if (!navigator.locks) return resolve('unsupported');
    let got = false;
    navigator.locks
      .request(NAME, options, () => {
        got = true;
        resolve('held');
        return new Promise<void>((done) => (free = done));
      })
      .catch((error: unknown) => {
        if (!got) return resolve(error instanceof DOMException && error.name === 'AbortError' ? 'busy' : 'unsupported');
        if (!holding) return;
        holding = false;
        whenLost();
      });
  });
}

/** Makes this the tab that edits, unless another one is. Waits up to `ms`, as a reloading page takes a moment to let go. */
export async function claim(ms: number): Promise<boolean> {
  if (holding) return true;
  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), ms);
  let result = await lock({ signal: waiting.signal });
  clearTimeout(timer);
  if (result === 'unsupported') result = (await askTabs({ kind: 'hello' }, 'here', 300)) ? 'busy' : 'held';
  holding = result === 'held';
  return holding;
}

/** After letGo(): waits until the tab that asked has taken over, unless it is gone. */
export async function taken(): Promise<void> {
  for (let n = 0; n < 10; n++) {
    if (await askTabs({ kind: 'hello' }, 'here', 100)) return;
  }
}

/** Asks the tab that edits to save and let go, then takes over, even from one that does not answer. */
export async function takeOver(): Promise<Left> {
  if (await claim(100)) return { unsaved: false };
  const answer = await askTabs({ kind: 'take' }, 'given', 4000);
  if (!(answer && (await claim(1000)))) {
    await lock({ steal: true });
    holding = true;
  }
  return answer?.kind === 'given' ? { unsaved: answer.unsaved, images: answer.images } : { unsaved: false };
}

export function letGo(left: Left = { unsaved: false }): void {
  if (!holding) return;
  holding = false;
  free?.();
  free = undefined;
  send({ kind: 'given', ...left });
}
