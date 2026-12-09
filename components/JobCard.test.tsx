import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { checkExtraction, type JobAnalysis } from '@/core/analysis';
import { extraction, POSTING_EN, profile } from '@/core/fixtures';
import { scoreFit } from '@/core/score';
import { JobCard } from './JobCard';

const analysis = (overrides = {}): JobAnalysis => ({
  ...checkExtraction(extraction(overrides), POSTING_EN),
  site: 'linkedin',
  jobId: '4000000001',
  url: 'https://www.linkedin.com/jobs/view/4000000001/',
  meta: { model: 'fake', promptVersion: 1, analyzedAt: 0, usage: { inputTokens: 0, outputTokens: 0 } },
});

const render = (a: JobAnalysis) => renderToStaticMarkup(<JobCard analysis={a} />);

describe('JobCard', () => {
  it('renders a full analysis', () => {
    const html = render(analysis());
    expect(html).toContain('German is a plus');
    expect(html).toContain('€70,000 – €85,000 / year');
    expect(html).toContain('Kubernetes');
    expect(html).not.toContain('unverified');
  });

  it('renders a posting that states no salary and nothing else', () => {
    const html = render(
      analysis({
        salary: { min: null, max: null, currency: null, period: null, quote: null },
        stack: [],
        german: { requirement: 'none', level: null, evidence: [] },
      }),
    );
    expect(html).toContain('Not stated');
    expect(html).toContain('No German needed');
  });

  it('flags a quote that is not in the posting', () => {
    const html = render(analysis({ visaSponsorship: { value: 'offered', quote: 'We sponsor visas' } }));
    expect(html).toContain('unverified');
  });

  it('shows no score without a profile', () => {
    const html = render(analysis());
    expect(html).not.toContain('Fit score');
    expect(html).not.toContain('✓');
  });

  it('shows the score, its reasons and which skills the user has', () => {
    const a = analysis();
    const html = renderToStaticMarkup(<JobCard analysis={a} fit={scoreFit(a, profile())} />);
    expect(html).toContain('<span class="fit-score">95</span>');
    expect(html).toContain('Strong fit');
    expect(html).toContain('Missing 1 of 1 nice-to-haves: Kubernetes');
    expect(html).toMatch(/class="have"[^>]*>✓ TypeScript/);
    expect(html).toMatch(/class="missing"[^>]*>✗ Kubernetes/);
  });
});

describe('JobCard: agency and Blue Card', () => {
  const NOW = new Date(2026, 5, 1);

  it('shows who posted and the Blue Card check', () => {
    const html = renderToStaticMarkup(<JobCard analysis={analysis()} now={NOW} />);
    expect(html).toContain('The employer');
    expect(html).toContain('Above both thresholds (€50,700, and €45,934 for IT and other shortage jobs)');
    expect(html).toContain('2026 thresholds');
    expect(html).not.toContain('not in the extension yet');
  });

  it('highlights an agency', () => {
    const html = renderToStaticMarkup(<JobCard analysis={analysis({ hiringParty: { value: 'recruitment_agency', quote: null } })} now={NOW} />);
    expect(html).toContain('Recruitment agency');
    expect(html).toContain('tone-text-warn');
  });

  it('hides the Blue Card row without a salary, and says when the thresholds are old', () => {
    const none = analysis({ salary: { min: null, max: null, currency: null, period: null, quote: null } });
    expect(renderToStaticMarkup(<JobCard analysis={none} now={NOW} />)).not.toContain('Blue Card');
    expect(renderToStaticMarkup(<JobCard analysis={analysis()} now={new Date(2027, 1, 1)} />)).toContain(
      'the 2027 ones are not in the extension yet',
    );
  });
});
