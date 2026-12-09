// Loads the cases: the synthetic set from cases.ts, and real postings from
// eval/private/ if that folder exists. A private case is two files with the
// same name: `<id>.txt` (the posting as the extension read it) and
// `<id>.json` ({ "draft": false, "note": "...", "expect": { ... } }, see Expect
// in cases.ts). ~/Desktop/gxl/sosyal/tools/klartext-save-case.mjs writes both
// for the job open in the test browser, with a draft expectation to check.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CASES, type EvalCase } from './cases';

export const PRIVATE_DIR = join(import.meta.dirname, 'private');

export type LoadedCase = EvalCase & { set: 'synthetic' | 'private' };

export function loadCases({ includePrivate }: { includePrivate: boolean }): LoadedCase[] {
  const cases: LoadedCase[] = CASES.map((c) => ({ ...c, set: 'synthetic' }));
  if (!includePrivate || !existsSync(PRIVATE_DIR)) return cases;

  for (const file of readdirSync(PRIVATE_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const id = file.replace(/\.json$/, '');
    const txt = join(PRIVATE_DIR, `${id}.txt`);
    if (!existsSync(txt)) throw new Error(`eval/private/${file} has no ${id}.txt next to it`);
    const meta = JSON.parse(readFileSync(join(PRIVATE_DIR, file), 'utf8'));
    // A draft holds the model's own answer. Scoring it would reward the model
    // for agreeing with itself, so it waits until a person has checked it.
    if (meta.draft) {
      console.error(`eval/private/${file}: draft, not scored`);
      continue;
    }
    cases.push({ id: `private/${id}`, note: meta.note ?? '', text: readFileSync(txt, 'utf8'), expect: meta.expect, set: 'private' });
  }
  return cases;
}
