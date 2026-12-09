import { describe, expect, it } from 'vitest';
import { checkExtraction, type JobAnalysis } from './analysis';
import { extraction, POSTING_EN, profile } from './fixtures';
import type { History, JobRecord } from './history';
import { joinJobs, marketReport, median, MIN_FOR_MEDIAN } from './report';
import type { Extraction } from './schema';
import { scoreFit } from './score';

const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2026, 11, 9, 12);

const analysis = (jobId: string, overrides: Partial<Extraction> = {}, analyzedAt = NOW): JobAnalysis => ({
  ...checkExtraction(extraction(overrides), POSTING_EN),
  site: 'linkedin',
  jobId,
  url: `https://www.linkedin.com/jobs/view/${jobId}/`,
  meta: { model: 'fake-model', promptVersion: 3, analyzedAt, usage: { inputTokens: 1, outputTokens: 1 } },
});

const record = (jobId: string, overrides: Partial<JobRecord> = {}): JobRecord => ({
  site: 'linkedin',
  jobId,
  url: `https://www.linkedin.com/jobs/view/${jobId}/`,
  title: `Job ${jobId}`,
  company: `Company ${jobId}`,
  firstSeenAt: NOW,
  lastSeenAt: NOW,
  visits: 1,
  previousVisitAt: null,
  appliedAt: null,
  reposted: false,
  postedAgo: null,
  ...overrides,
});

const history = (...records: JobRecord[]): History => Object.fromEntries(records.map((r) => [`linkedin:${r.jobId}`, r]));

const report = (h: History, analyses: JobAnalysis[], options: Parameters<typeof marketReport>[1] = {}) =>
  marketReport(joinJobs(h, analyses), { now: NOW, ...options });

const german = (requirement: Extraction['german']['requirement'], level: Extraction['german']['level'] = null) => ({
  german: { requirement, level, evidence: [] },
});

describe('joinJobs', () => {
  it('pairs records with their newest analysis and keeps analyses without a record', () => {
    const jobs = joinJobs(history(record('1'), record('2')), [analysis('1', {}, NOW - DAY), analysis('1', { title: 'Newer' }), analysis('3')]);
    expect(jobs.map((j) => [j.key, j.record?.jobId ?? null, j.analysis?.title ?? null])).toEqual([
      ['linkedin:1', '1', 'Newer'],
      ['linkedin:2', '2', null],
      ['linkedin:3', null, 'Senior Full-Stack Engineer (m/w/d)'],
    ]);
  });
});

describe('marketReport', () => {
  it('is empty without jobs', () => {
    const r = report({}, []);
    expect(r).toMatchObject({ opened: 0, analysed: 0, merged: 0, applied: 0, skills: [], missing: null, fit: null });
    expect(r.salary).toMatchObject({ stated: 0, median: null });
  });

  it('counts opened jobs, but shares only over analysed ones', () => {
    const r = report(history(record('1'), record('2'), record('3')), [analysis('1', german('required', 'C1')), analysis('2', german('none'))]);
    expect(r.opened).toBe(3);
    expect(r.analysed).toBe(2);
    expect(r.german).toMatchObject({ required: 1, none: 1, implicit: 0, nice_to_have: 0 });
    expect(r.german.levels).toEqual([{ level: 'C1', count: 1 }]);
  });

  it('sorts German levels from lowest', () => {
    const r = report(history(record('1'), record('2'), record('3')), [
      analysis('1', german('required', 'C1')),
      analysis('2', german('required', 'B2')),
      analysis('3', german('required', 'C1')),
    ]);
    expect(r.german.levels).toEqual([
      { level: 'B2', count: 1 },
      { level: 'C1', count: 2 },
    ]);
  });

  it('counts the same title at the same company once, and as applied if any was', () => {
    const h = history(
      record('1', { company: 'Brightwave SE', title: 'Senior Developer (m/w/d)', lastSeenAt: NOW - 2 * DAY, appliedAt: NOW - 2 * DAY }),
      record('2', { company: 'Brightwave', title: 'Senior Developer', lastSeenAt: NOW }),
      record('3', { company: 'Brightwave', title: 'Data Engineer' }),
    );
    const r = report(h, [analysis('1', german('required')), analysis('2', german('none')), analysis('3')]);
    expect(r).toMatchObject({ opened: 3, merged: 1, analysed: 2, applied: 1 });
    // The newest analysed posting stands for the group.
    expect(r.german).toMatchObject({ required: 0, none: 1, nice_to_have: 1 });
    expect(r.companies).toEqual([{ name: 'Brightwave', count: 2 }]);
  });

  it('prefers an analysed posting in a merged group', () => {
    const h = history(record('1', { company: 'Acme', title: 'Dev', lastSeenAt: NOW - DAY }), record('2', { company: 'Acme', title: 'Dev' }));
    expect(report(h, [analysis('1')]).analysed).toBe(1);
  });

  it('does not merge jobs without a title or company', () => {
    const h = history(record('1', { company: null, title: 'Dev' }), record('2', { company: null, title: 'Dev' }));
    expect(report(h, []).merged).toBe(0);
  });

  it('keeps only jobs opened since the window start', () => {
    const h = history(record('1', { lastSeenAt: NOW - 40 * DAY }), record('2', { lastSeenAt: NOW - DAY }));
    const r = report(h, [analysis('1'), analysis('2')], { since: NOW - 30 * DAY });
    expect(r).toMatchObject({ since: NOW - 30 * DAY, opened: 1, analysed: 1 });
  });

  it('uses the analysis time for analyses without a record', () => {
    const r = report({}, [analysis('9', {}, NOW - 40 * DAY)], { since: NOW - 30 * DAY });
    expect(r.opened).toBe(0);
  });

  describe('salary', () => {
    const salary = (min: number | null, max: number | null, period: 'year' | 'month' | 'hour' = 'year', currency = 'EUR') => ({
      salary: { min, max, currency, period, quote: null },
    });

    it('takes the middle of each range per year, and the median once there are enough', () => {
      const h = history(record('1'), record('2'), record('3'), record('4'), record('5'));
      const r = report(h, [
        analysis('1', salary(60_000, 80_000)),
        analysis('2', salary(null, 90_000)),
        analysis('3', salary(5_000, 6_000, 'month')),
        analysis('4', salary(50, 70, 'hour')),
        analysis('5', salary(null, null)),
      ]);
      expect(r.salary.values).toEqual([66_000, 70_000, 90_000]);
      expect(r.salary.stated).toBe(3);
      expect(r.salary.median).toBe(70_000);
    });

    it('gives no median below the minimum', () => {
      const r = report(history(record('1')), [analysis('1', salary(60_000, 80_000))]);
      expect(MIN_FOR_MEDIAN).toBeGreaterThan(1);
      expect(r.salary.median).toBeNull();
      expect(r.salary.values).toEqual([70_000]);
    });

    it('counts ranges that reach the Blue Card IT threshold at their bottom', () => {
      const h = history(record('1'), record('2'), record('3'));
      const r = report(h, [analysis('1', salary(50_000, 70_000)), analysis('2', salary(40_000, 60_000)), analysis('3', salary(null, 90_000))]);
      expect(r.salary.blueCard).toEqual({ year: 2026, threshold: 45_934.2, reached: 1 });
    });
  });

  it('counts agencies, by their known name first', () => {
    const agency = (company: string, quote: string | null = null) =>
      ({ company, hiringParty: { value: 'recruitment_agency', quote } }) satisfies Partial<Extraction>;
    const h = history(record('1'), record('2'), record('3'), record('4'));
    const r = report(h, [analysis('1', agency('Hays AG')), analysis('2', agency('Hays')), analysis('3', agency('develop GmbH')), analysis('4')]);
    expect(r.hiring).toMatchObject({ recruitment_agency: 3, direct_employer: 1 });
    expect(r.hiring.agencies).toEqual([
      { name: 'Hays', count: 2 },
      { name: 'develop GmbH', count: 1 },
    ]);
  });

  it('counts each skill once per job, with how many require it', () => {
    const stack = (...items: [string, 'required' | 'nice_to_have'][]) => ({
      stack: items.map(([name, requirement]) => ({ name, requirement, quote: null })),
    });
    const h = history(record('1'), record('2'), record('3'));
    const r = report(h, [
      analysis('1', stack(['TypeScript', 'required'], ['TS', 'nice_to_have'], ['Kubernetes', 'nice_to_have'])),
      analysis('2', stack(['TypeScript', 'required'], ['Node.js', 'required'])),
      analysis('3', stack(['typescript', 'nice_to_have'], ['NodeJS', 'required'])),
    ]);
    expect(r.skills).toEqual([
      { name: 'TypeScript', count: 3, required: 2 },
      { name: 'Node.js', count: 2, required: 2 },
      { name: 'Kubernetes', count: 1, required: 0 },
    ]);
  });

  it('lists missing must-haves and fit scores only with a profile', () => {
    const stack = { stack: [{ name: 'Go', requirement: 'required' as const, quote: null }, { name: 'TypeScript', requirement: 'required' as const, quote: null }] };
    const h = history(record('1'), record('2'));
    const without = report(h, [analysis('1', stack), analysis('2')]);
    expect(without.missing).toBeNull();
    expect(without.fit).toBeNull();

    const r = report(h, [analysis('1', stack), analysis('2')], { profile: profile() });
    expect(r.missing).toEqual([{ name: 'Go', count: 1 }]);
    const scores = [scoreFit(analysis('1', stack), profile()).score, scoreFit(analysis('2'), profile()).score];
    expect(scores[0]).toBeLessThan(scores[1]!);
    expect(r.fit).toEqual({ median: (scores[0]! + scores[1]!) / 2, bands: { strong: 2, good: 0, fair: 0, weak: 0 } });
  });

  it('counts workplace, seniority, visa and relocation', () => {
    const h = history(record('1'), record('2'));
    const r = report(h, [
      analysis('1', { workplace: { value: 'remote', detail: null, quote: null }, visaSponsorship: { value: 'offered', quote: null } }),
      analysis('2', { seniority: { value: 'mid', quote: null }, relocation: { value: 'offered', quote: null }, visaSponsorship: { value: 'not_offered', quote: null } }),
    ]);
    expect(r.workplace).toMatchObject({ remote: 1, hybrid: 1 });
    expect(r.seniority).toMatchObject({ senior: 1, mid: 1 });
    expect(r.visa).toEqual({ offered: 1, notOffered: 1 });
    expect(r.relocation).toEqual({ offered: 1 });
  });
});

describe('median', () => {
  it('handles odd, even and empty lists', () => {
    expect(median([1, 2, 3])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('marketReport rows', () => {
  it('lists every job, best fit first, with the merged and unanalysed ones', () => {
    const h = history(
      record('1', { company: 'Acme', title: 'Dev', lastSeenAt: NOW - DAY, appliedAt: NOW - DAY }),
      record('2', { company: 'Acme', title: 'Dev' }),
      record('3'),
      record('4', { lastSeenAt: NOW - 3 * DAY }),
    );
    const go = { stack: [{ name: 'Go', requirement: 'required' as const, quote: null }] };
    const r = report(h, [analysis('2', go), analysis('3')], { profile: profile() });
    expect(r.rows.map((row) => [row.key, row.postings, row.applied, row.german?.requirement ?? null, row.fit !== null])).toEqual([
      ['linkedin:3', 1, false, 'nice_to_have', true],
      ['linkedin:2', 2, true, 'nice_to_have', true],
      ['linkedin:4', 1, false, null, false],
    ]);
    expect(r.rows[0]).toMatchObject({ title: 'Job 3', company: 'Company 3', salary: 77_500, agency: false, workplace: 'hybrid' });
  });

  it('sorts newest first without a profile', () => {
    const h = history(record('1', { lastSeenAt: NOW - DAY }), record('2'));
    expect(report(h, [analysis('1'), analysis('2')]).rows.map((row) => row.key)).toEqual(['linkedin:2', 'linkedin:1']);
  });
});
