import { describe, expect, it } from 'vitest';
import { historyNotices, recordKey } from '@/core/history';
import { PROMPT_VERSION } from '@/core/prompt';
import { joinJobs, marketReport } from '@/core/report';
import { CASES } from '@/eval/cases';
import { DEMO_NOW, DEMO_PROFILE, type DemoData } from './data';
import saved from './data.json';

const data = saved as DemoData;

// demo/data.json is generated (npm run demo:data); these catch a stale or hand-edited file.
describe('demo data', () => {
  it('comes from the current prompt', () => {
    for (const a of data.analyses) expect(a.meta.promptVersion).toBe(PROMPT_VERSION);
  });

  it('has a synthetic posting and a history record for every analysis', () => {
    for (const a of data.analyses) {
      expect(data.postings[a.jobId]).toBe(CASES.find((c) => c.id === a.jobId)?.text);
      expect(data.history[recordKey(a)]).toBeDefined();
    }
  });

  it('dates everything before DEMO_NOW', () => {
    for (const r of Object.values(data.history)) expect(r.lastSeenAt).toBeLessThanOrEqual(DEMO_NOW);
  });

  it('shows each kind of notice somewhere', () => {
    const kinds = new Set(Object.values(data.history).flatMap((r) => historyNotices(r, data.history).map((n) => n.kind)));
    expect([...kinds].sort()).toEqual(['applied', 'appliedCompany', 'linkedinRepost', 'repost', 'seen', 'seenCompany']);
  });

  it('makes a report with a repost merged and a median salary', () => {
    const r = marketReport(joinJobs(data.history, data.analyses), { profile: DEMO_PROFILE, since: null, now: DEMO_NOW });
    expect(r.analysed).toBe(data.analyses.length);
    expect(r.merged).toBe(1);
    expect(r.salary.median).not.toBeNull();
  });
});
