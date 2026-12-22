// Older menu.json → current schemaVersion (newer code always reads menus
// made by older code; see docs/architecture.md).
//
// To change the format: bump CURRENT_SCHEMA_VERSION, update schema.ts, and add
// a step here that turns a version N document into version N+1. Steps run in
// order, so a version 1 menu goes through every step up to the current one.

import { PROJECT_SITE } from './project';

export const CURRENT_SCHEMA_VERSION = 1;

type Doc = Record<string, unknown>;

const steps: Record<number, (doc: Doc) => Doc> = {
  // 1: (doc) => ({ ...doc, schemaVersion: 2, ... }),
};

export type MigrateResult = { ok: true; doc: Doc; from: number } | { ok: false; message: string };

export function migrate(input: unknown): MigrateResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, message: 'menu.json should contain a menu (a JSON object), but it contains something else.' };
  }
  const doc = input as Doc;
  const version = doc.schemaVersion;
  if (version === undefined) {
    return { ok: false, message: 'menu.json has no "schemaVersion". Menus exported from the editor always have one.' };
  }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, message: `menu.json has an unknown "schemaVersion" (${JSON.stringify(version)}).` };
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      message:
        `This menu was made with a newer version of Bring Your Own Menu (format ${version}) than this editor (format ${CURRENT_SCHEMA_VERSION}). ` +
        `Open it in the editor on the project's site, which is always the newest: ${PROJECT_SITE}edit/`,
    };
  }
  let current = doc;
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = steps[v];
    if (!step) return { ok: false, message: `There is no way to upgrade a menu from format ${v}.` };
    current = step(current);
  }
  return { ok: true, doc: current, from: version };
}
