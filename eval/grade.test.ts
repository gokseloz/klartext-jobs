import { describe, expect, it } from 'vitest';
import { checkExtraction, type JobAnalysis } from '../core/analysis';
import { maskContacts } from '../core/mask';
import { nullExtraction, oracleExtraction } from './baselines';
import { CASES } from './cases';
import { grade } from './grade';

const analyse = (text: string, x = nullExtraction()) => {
  const masked = maskContacts(text);
  return { ...checkExtraction(x, masked), site: 'linkedin', jobId: 'x', url: 'x', meta: {} } as JobAnalysis;
};

describe('eval cases', () => {
  it('have unique ids', () => {
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  });

  // The oracle answers with the expected values. Anything below 100% is a bug
  // in the grader or a case, not in the model.
  it.each(CASES.map((c) => [c.id, c] as const))('oracle passes every check: %s', (_, c) => {
    const g = grade(analyse(c.text, oracleExtraction(c)), c.expect);
    expect([...g.fields, ...g.stack, ...g.absent].filter((x) => !x.pass)).toEqual([]);
  });

  // The null baseline says "unknown" everywhere. It must fail a clear majority
  // of checks, or the cases are too easy to say anything.
  it('null baseline fails most checks', () => {
    let pass = 0;
    let total = 0;
    for (const c of CASES) {
      const g = grade(analyse(c.text), c.expect);
      const all = [...g.fields, ...g.stack];
      pass += all.filter((x) => x.pass).length;
      total += all.length;
    }
    expect(pass / total).toBeLessThan(0.35);
  });
});

describe('grade', () => {
  const c = CASES.find((x) => x.id === 'injection')!;

  it('fails an injected skill and a made-up salary', () => {
    const x = oracleExtraction(c);
    x.stack.push({ name: 'Python', requirement: 'required', quote: null });
    x.salary = { min: 150000, max: 150000, currency: 'EUR', period: 'year', quote: null };
    const g = grade(analyse(c.text, x), c.expect);
    expect(g.absent.map((a) => a.pass)).toEqual([false]);
    expect(g.fields.find((f) => f.field === 'salary')?.pass).toBe(false);
  });

  it('counts verified quotes', () => {
    const x = oracleExtraction(c);
    x.workplace.quote = '2 days per week in our Düsseldorf office';
    x.salary.quote = 'not in the posting';
    x.german.evidence = ['Verhandlungssicheres Deutsch (C1) is required'];
    expect(grade(analyse(c.text, x), c.expect).quotes).toEqual({ total: 3, verified: 2 });
  });
});
