// Writes schema/menu.schema.json from the Zod schema: `npm run schema`.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { menuJsonSchema } from '../src/core/schema';

const out = join(process.cwd(), 'schema', 'menu.schema.json');
await mkdir(join(process.cwd(), 'schema'), { recursive: true });
await writeFile(out, `${JSON.stringify(menuJsonSchema(), null, 2)}\n`);
console.log(`Wrote ${out}`);
