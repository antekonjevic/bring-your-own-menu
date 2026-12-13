// What every fork starts from. A menu.zip committed here would be published by
// every new fork; a change to the menu folder would make Sync fork conflict.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers';

function tracked(path: string): string[] | null {
  try {
    return execFileSync('git', ['ls-files', '--', path], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    return null; // not a git checkout, such as a downloaded archive
  }
}

describe('the upstream repository', () => {
  it('commits no menu bundle, only the README, in the menu folder', () => {
    const files = tracked('menu');
    if (files === null) return;
    expect(files.filter((f) => f !== 'menu/README.md')).toEqual([]);
  });

  it('does not ignore uploaded bundles', () => {
    const ignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
    expect(ignore).not.toMatch(/^\/?menu\b/m);
    expect(ignore).not.toMatch(/^\*\.zip$/m);
  });
});
