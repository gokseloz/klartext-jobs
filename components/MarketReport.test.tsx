import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { checkExtraction, type JobAnalysis } from '@/core/analysis';
import { extraction, POSTING_EN, profile } from '@/core/fixtures';
import { joinJobs, marketReport } from '@/core/report';
import type { Extraction } from '@/core/schema';
import { MarketReport } from './MarketReport';

const NOW = Date.UTC(2026, 11, 9, 12);

const analysis = (jobId: string, overrides: Partial<Extraction> = {}): JobAnalysis => ({
  ...checkExtraction(extraction(overrides), POSTING_EN),
  site: 'linkedin',
  jobId,
  url: `https://www.linkedin.com/jobs/view/${jobId}/`,
  meta: { model: 'fake-model', promptVersion: 3, analyzedAt: NOW, usage: { inputTokens: 1, outputTokens: 1 } },
});

const render = (analyses: JobAnalysis[], withProfile = false) =>
  renderToStaticMarkup(<MarketReport report={marketReport(joinJobs({}, analyses), { now: NOW, profile: withProfile ? profile() : null })} />);

describe('MarketReport', () => {
  it('says when there are no jobs', () => {
    expect(render([])).toContain('No jobs yet');
  });

  it('shows tiles, a small-sample hint and shares in the accessible names', () => {
    const html = render([
      analysis('1', { german: { requirement: 'required', level: 'C1', evidence: [] } }),
      analysis('2', { title: 'Backend Engineer', german: { requirement: 'none', level: null, evidence: [] }, salary: { min: null, max: null, currency: null, period: null, quote: null } }),
    ]);
    expect(html).toContain('Jobs analysed');
    expect(html).toContain('50%');
    expect(html).toContain('Based on 2 jobs');
    expect(html).toContain('aria-label="Required: 1 of 2 (50%). Levels: C1 ×1"');
    // One salary: listed, no median.
    expect(html).toContain('€78k a year (a median needs 3)');
  });

  it('shows the missing must-haves and the fit only with a profile', () => {
    const stack = { stack: [{ name: 'Go', requirement: 'required' as const, quote: null }] };
    expect(render([analysis('1', stack)])).not.toContain('Must-haves you don');
    const html = render([analysis('1', stack)], true);
    expect(html).toContain('Must-haves you don');
    expect(html).toContain('Median fit');
  });
});
