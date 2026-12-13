import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { Menu } from '../src/core/schema';
import { formatProblems, validateMenu } from '../src/core/validate';

// ── Examples ─────────────────────────────────────────────────────────────

async function readTree(dir: string, base = dir, out = new Map<string, Uint8Array>()): Promise<Map<string, Uint8Array>> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await readTree(path, base, out);
    else if (!entry.name.startsWith('.')) out.set(relative(base, path).split('\\').join('/'), new Uint8Array(await readFile(path)));
  }
  return out;
}

export async function loadExamples(examplesDir: string): Promise<{ name: string; menu: Menu; files: Map<string, Uint8Array> }[]> {
  const names = (await readdir(examplesDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const examples = [];
  for (const name of names.sort()) {
    const dir = join(examplesDir, name);
    const doc: unknown = JSON.parse(await readFile(join(dir, 'menu.json'), 'utf8'));
    const files = new Map([...(await readTree(join(dir, 'assets')))].map(([p, b]) => [`assets/${p}`, b] as const));
    const result = validateMenu(doc, new Set(files.keys()));
    if (!result.ok) throw new Error(`examples/${name} is invalid:\n${formatProblems(result.problems).join('\n')}`);
    examples.push({ name, menu: result.menu, files });
  }
  return examples;
}

