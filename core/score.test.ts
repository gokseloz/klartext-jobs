import { describe, expect, it } from 'vitest';
import { checkExtraction, type JobAnalysis } from './analysis';
import { extraction, POSTING_EN, profile } from './fixtures';
import type { Extraction } from './schema';
import { PENALTY, sameCity, scoreFit, yearlySalary } from './score';

const analysis = (overrides: Partial<Extraction> = {}, text = POSTING_EN): JobAnalysis => ({
  ...checkExtraction(extraction(overrides), text),
  site: 'linkedin',
  jobId: '1',
  url: 'x',
  meta: { model: 'fake', promptVersion: 1, analyzedAt: 0, usage: { inputTokens: 0, outputTokens: 0 } },
});

const reason = (fit: ReturnType<typeof scoreFit>, topic: string) => fit.reasons.find((r) => r.topic === topic);

describe('scoreFit', () => {
  it('gives a matching job 100 minus only what is really missing', () => {
    const fit = scoreFit(analysis(), profile());
    // The only gap: Kubernetes, the one nice-to-have.
    expect(fit.score).toBe(100 - PENALTY.niceToHave);
    expect(fit.band).toBe('strong');
    expect(fit.skills.matched).toEqual([{ job: 'TypeScript', profile: 'TypeScript' }]);
    expect(fit.skills.niceMissing).toEqual(['Kubernetes']);
    expect(fit.reasons[0]).toMatchObject({ topic: 'niceToHave', tone: 'bad', points: -5, verified: true });
  });

  it('is deterministic', () => {
    expect(scoreFit(analysis(), profile())).toEqual(scoreFit(analysis(), profile()));
  });

  describe('German', () => {
    const required = (level: Extraction['german']['level']) =>
      analysis({ german: { requirement: 'required', level, evidence: ['German is a plus'] } });

    it.each([
      ['C1', 'B1', -PENALTY.germanShort],
      ['B2', 'B1', -PENALTY.germanSlightlyShort],
      ['B1', 'B1', 0],
      ['B2', 'C2', 0],
      ['A1', null, -PENALTY.germanShort],
    ] as const)('required %s, user %s → %i', (need, user, points) => {
      expect(reason(scoreFit(required(need), profile({ german: user })), 'german')?.points).toBe(points);
    });

    it('reads "required" without a level as B2 and says so', () => {
      const r = reason(scoreFit(required(null), profile({ german: 'B1' })), 'german')!;
      expect(r.points).toBe(-PENALTY.germanSlightlyShort);
      expect(r.text).toContain('read as B2');
    });

    it('costs less when German is only implicit or a plus', () => {
      const implicit = analysis({ german: { requirement: 'implicit', level: null, evidence: [] } });
      expect(reason(scoreFit(implicit, profile({ german: 'B1' })), 'german')?.points).toBe(-PENALTY.germanImplicit);
      expect(reason(scoreFit(implicit, profile({ german: 'B2' })), 'german')?.points).toBe(0);
      expect(reason(scoreFit(analysis(), profile({ german: null })), 'german')?.points).toBe(-PENALTY.germanPlus);
    });

    it('flags a German penalty that rests on unverified evidence', () => {
      const a = analysis({ german: { requirement: 'required', level: 'C1', evidence: ['Fließendes Deutsch ist Pflicht'] } });
      expect(reason(scoreFit(a, profile()), 'german')).toMatchObject({ points: -PENALTY.germanShort, verified: false });
    });
  });

  describe('skills', () => {
    const stack = (required: string[], nice: string[] = []) =>
      analysis({
        stack: [
          ...required.map((name) => ({ name, requirement: 'required' as const, quote: null })),
          ...nice.map((name) => ({ name, requirement: 'nice_to_have' as const, quote: null })),
        ],
      });

    it('costs a share of the must-have penalty per missing skill', () => {
      const fit = scoreFit(stack(['TypeScript', 'Node.js', 'Go', 'AWS']), profile());
      // Go and Node.js missing; AWS is covered by "AWS Lambda".
      expect(fit.skills.missing).toEqual(['Node.js', 'Go']);
      expect(fit.skills.matched).toContainEqual({ job: 'AWS', profile: 'AWS Lambda' });
      expect(reason(fit, 'mustHave')).toMatchObject({ points: -Math.round(PENALTY.mustHave / 2), text: 'Missing 2 of 4 must-haves: Node.js, Go' });
    });

    it('says when a posting lists no must-haves', () => {
      expect(reason(scoreFit(stack([]), profile()), 'mustHave')).toMatchObject({ tone: 'unknown', points: 0 });
    });
  });

  it('scores seniority steps up harder than down, capped', () => {
    const lead = analysis({ seniority: { value: 'principal', quote: null } });
    expect(reason(scoreFit(lead, profile({ seniority: 'mid' })), 'seniority')?.points).toBe(-PENALTY.seniorityUpMax);
    const junior = analysis({ seniority: { value: 'junior', quote: null } });
    expect(reason(scoreFit(junior, profile()), 'seniority')?.points).toBe(-PENALTY.seniorityDownMax);
    const mid = analysis({ seniority: { value: 'mid', quote: null } });
    expect(reason(scoreFit(mid, profile()), 'seniority')?.points).toBe(-PENALTY.seniorityDown);
  });

  it('checks workplace and, unless remote, the city', () => {
    const onsiteMunich = analysis({
      workplace: { value: 'onsite', detail: null, quote: null },
      location: { value: 'Munich', quote: null },
    });
    const fit = scoreFit(onsiteMunich, profile());
    expect(reason(fit, 'workplace')?.points).toBe(-PENALTY.workplace);
    expect(reason(fit, 'location')).toMatchObject({ points: -PENALTY.location, text: 'In Munich, not in Nürnberg' });

    const remote = analysis({ workplace: { value: 'remote', detail: null, quote: null }, location: { value: 'Berlin', quote: null } });
    expect(reason(scoreFit(remote, profile()), 'location')).toBeUndefined();
  });

  it('compares the top of the salary range with the minimum, and never punishes a missing salary', () => {
    const low = analysis({ salary: { min: 50000, max: 60000, currency: 'EUR', period: 'year', quote: null } });
    expect(reason(scoreFit(low, profile()), 'salary')?.points).toBe(-PENALTY.salary);
    const none = analysis({ salary: { min: null, max: null, currency: null, period: null, quote: null } });
    expect(reason(scoreFit(none, profile()), 'salary')).toMatchObject({ tone: 'unknown', points: 0 });
    expect(reason(scoreFit(low, profile({ minSalary: null })), 'salary')).toBeUndefined();
  });

  it('checks visa sponsorship only for users who need it', () => {
    const noVisa = analysis({ visaSponsorship: { value: 'not_offered', quote: null } });
    expect(reason(scoreFit(noVisa, profile()), 'visa')).toBeUndefined();
    expect(reason(scoreFit(noVisa, profile({ needsVisa: true })), 'visa')?.points).toBe(-PENALTY.visa);
    expect(reason(scoreFit(analysis(), profile({ needsVisa: true })), 'visa')?.tone).toBe('unknown');
  });

  it('checks the contract type and English', () => {
    const freelance = analysis({ contract: { value: 'freelance', quote: null } });
    expect(reason(scoreFit(freelance, profile()), 'contract')?.points).toBe(-PENALTY.contract);
    expect(reason(scoreFit(analysis(), profile({ english: 'B1' })), 'english')?.points).toBe(-PENALTY.english);
  });

  it('never goes below 0 and sorts the worst reasons first', () => {
    const bad = analysis({
      seniority: { value: 'principal', quote: null },
      workplace: { value: 'onsite', detail: null, quote: null },
      location: { value: 'Hamburg', quote: null },
      contract: { value: 'freelance', quote: null },
      german: { requirement: 'required', level: 'C2', evidence: [] },
      visaSponsorship: { value: 'not_offered', quote: null },
      stack: [{ name: 'Cobol', requirement: 'required', quote: null }],
    });
    const fit = scoreFit(bad, profile({ needsVisa: true, german: null, seniority: 'junior' }));
    expect(fit.score).toBe(0);
    expect(fit.band).toBe('weak');
    const points = fit.reasons.filter((r) => r.tone === 'bad').map((r) => r.points);
    expect(points).toEqual([...points].sort((x, y) => x - y));
  });
});

describe('sameCity', () => {
  it.each([
    ['Nuremberg, Bavaria, Germany', ['Nürnberg'], true],
    ['Nürnberg oder Berlin', ['Nuremberg'], true],
    ['Munich Metropolitan Area', ['München'], true],
    ['Erlangen/Nuremberg', ['Nuremberg'], true],
    ['Frankfurt am Main', ['Frankfurt am Main'], true],
    ['Bad Homburg', ['Bad Homburg'], true],
    ['Fürth', ['Nürnberg'], false],
    ['Berlin', ['Nürnberg', 'Munich'], false],
  ])('%s in %j → %s', (location, cities, want) => {
    expect(sameCity(location, cities)).toBe(want);
  });
});

describe('yearlySalary', () => {
  it.each([
    [{ min: 65000, max: 85000, currency: 'EUR', period: 'year' }, 85000],
    [{ min: null, max: 85000, currency: 'EUR', period: null }, 85000],
    [{ min: 5000, max: null, currency: 'EUR', period: 'month' }, 60000],
    [{ min: 5000, max: null, currency: null, period: null }, null],
    [{ min: 80, max: 100, currency: 'EUR', period: 'hour' }, null],
    [{ min: 90000, max: null, currency: 'CHF', period: 'year' }, null],
  ] as const)('%j → %s', (salary, top) => {
    expect(yearlySalary(salary)?.top ?? null).toBe(top);
  });

  it('keeps the bottom of the range, per year', () => {
    expect(yearlySalary({ min: 4000, max: 5000, currency: 'EUR', period: 'month' })).toEqual({ bottom: 48000, top: 60000 });
    expect(yearlySalary({ min: null, max: 85000, currency: 'EUR', period: 'year' })).toEqual({ bottom: null, top: 85000 });
  });
});
