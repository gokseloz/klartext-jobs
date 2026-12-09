// Grades one analysis against the expected values of its case. Pure and
// deterministic: no LLM judge, every check is an exact comparison.
import type { JobAnalysis } from '../core/analysis';
import { skillMatches } from '../core/skills';
import type { Expect } from './cases';

export type Check = { field: string; pass: boolean; want: unknown; got: unknown };

export type Grade = {
  /** One check per graded scalar field (seniority, salary, german, …). */
  fields: Check[];
  /** One check per expected skill: found with the expected requirement. */
  stack: Check[];
  /** One check per skill that must not appear (made up or injected). */
  absent: Check[];
  /** Quotes the model returned, and how many were found in the posting. */
  quotes: { total: number; verified: number };
};

const list = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value]);
const oneOf = <T>(want: T | T[], got: T) => list(want).includes(got);
const lower = (s: string) => s.toLowerCase();

export function grade(a: JobAnalysis, want: Expect): Grade {
  const fields: Check[] = [];
  const check = (field: string, pass: boolean, w: unknown, got: unknown) => fields.push({ field, pass, want: w, got });

  if (want.company !== undefined) {
    check('company', a.company !== null && lower(a.company).includes(lower(want.company)), want.company, a.company);
  }
  if (want.seniority !== undefined) check('seniority', oneOf(want.seniority, a.seniority.value), want.seniority, a.seniority.value);
  if (want.workplace !== undefined) check('workplace', oneOf(want.workplace, a.workplace.value), want.workplace, a.workplace.value);
  if (want.location !== undefined) {
    const got = a.location.value;
    const pass = want.location === null ? got === null : got !== null && want.location.some((l) => lower(got).includes(lower(l)));
    check('location', pass, want.location, got);
  }
  if (want.contract !== undefined) check('contract', oneOf(want.contract, a.contract.value), want.contract, a.contract.value);
  if (want.salary !== undefined) {
    const s = a.salary.value;
    const w = want.salary;
    const pass =
      w === null
        ? s.min === null && s.max === null
        : s.min === w.min &&
          s.max === w.max &&
          (w.currency === undefined || (s.currency ?? '').toUpperCase() === w.currency) &&
          (w.period === undefined || s.period === w.period);
    check('salary', pass, w, s);
  }
  if (want.german !== undefined) {
    check('german', a.german.requirement === want.german.requirement, want.german.requirement, a.german.requirement);
    if (want.german.level !== undefined) {
      check('germanLevel', oneOf(want.german.level, a.german.level), want.german.level, a.german.level);
    }
  }
  if (want.english !== undefined) check('english', oneOf(want.english, a.english.value), want.english, a.english.value);
  if (want.hiringParty !== undefined) check('hiringParty', a.agency.value === want.hiringParty, want.hiringParty, a.agency.value);
  if (want.visaSponsorship !== undefined) {
    check('visaSponsorship', a.visaSponsorship.value === want.visaSponsorship, want.visaSponsorship, a.visaSponsorship.value);
  }
  if (want.relocation !== undefined) check('relocation', a.relocation.value === want.relocation, want.relocation, a.relocation.value);

  const stack: Check[] = [];
  const expected = [
    ...(want.stack?.required ?? []).map((s) => [s, 'required'] as const),
    ...(want.stack?.niceToHave ?? []).map((s) => [s, 'nice_to_have'] as const),
  ];
  for (const [aliases, requirement] of expected) {
    const hit = a.stack.find((s) => skillMatches(s.value, aliases));
    stack.push({
      field: `stack:${aliases}`,
      pass: hit?.requirement === requirement,
      want: requirement,
      got: hit ? hit.requirement : 'missing',
    });
  }
  const absent: Check[] = (want.stack?.absent ?? []).map((aliases) => {
    const hit = a.stack.find((s) => skillMatches(s.value, aliases));
    return { field: `absent:${aliases}`, pass: !hit, want: 'absent', got: hit?.value ?? 'absent' };
  });

  return { fields, stack, absent, quotes: countQuotes(a) };
}

/** Every quote the model gave, from single fields, the stack and the German evidence. */
export function countQuotes(a: JobAnalysis) {
  const quoted = [a.agency, a.seniority, a.workplace, a.location, a.contract, a.salary, a.english, a.visaSponsorship, a.relocation, ...a.stack];
  const all = [
    ...quoted.filter((q) => q.quote !== null).map((q) => q.verified),
    ...a.german.evidence.map((e) => e.verified),
  ];
  return { total: all.length, verified: all.filter(Boolean).length };
}
