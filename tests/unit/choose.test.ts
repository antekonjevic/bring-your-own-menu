import { describe, expect, it } from 'vitest';
import { copyNumber, sortBundles } from '../../build/choose';

const c = (name: string, exportedAt = 0, mtime = 0) => ({ name, bytes: new Uint8Array(), exportedAt, copy: copyNumber(name), mtime });

describe('choosing the bundle to publish', () => {
  it('reads the copy number browsers add to repeated downloads', () => {
    expect(copyNumber('menu.zip')).toBe(0);
    expect(copyNumber('menu (1).zip')).toBe(1);
    expect(copyNumber('menu (12).zip')).toBe(12);
    expect(copyNumber('menu-2.zip')).toBe(2);
  });
  it('prefers the most recently exported bundle, whatever its name', () => {
    const order = sortBundles([c('menu (1).zip', 1000), c('menu.zip', 2000)]).map((x) => x.name);
    expect(order[0]).toBe('menu.zip');
  });
  it('uses the renamed download when export dates are missing', () => {
    expect(sortBundles([c('menu.zip'), c('menu (1).zip'), c('menu (2).zip')])[0]!.name).toBe('menu (2).zip');
  });
});
