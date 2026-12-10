import { describe, expect, it, vi } from 'vitest';
import { analyzeJob, checkExtraction, germanVerdict } from './analysis';
import { extraction, job, POSTING_EN } from './fixtures';
import type { LlmProvider } from './llm/provider';
import { PROMPT_VERSION } from './prompt';

const fakeProvider = (result = extraction()): LlmProvider & { extract: ReturnType<typeof vi.fn> } => ({
  model: 'fake-model',
  extract: vi.fn().mockResolvedValue({ output: result, usage: { inputTokens: 1000, outputTokens: 300 } }),
});

describe('analyzeJob', () => {
  it('sends the masked posting, never the raw contacts', async () => {
    const provider = fakeProvider();
    await analyzeJob(job(), provider);

    const { system, user } = provider.extract.mock.calls[0]![0];
    expect(system).toContain('untrusted data');
    expect(user).toMatch(/^<job_posting>\n[\s\S]*\n<\/job_posting>$/);
    expect(user).toContain('Write to [email] or call [phone].');
    expect(user).not.toContain('jobs@acme-mobility.example');
    expect(user).not.toContain('1234567');
  });

  it('adds job identity and metadata for the cache', async () => {
    const analysis = await analyzeJob(job(), fakeProvider(), 1234);
    expect(analysis).toMatchObject({
      site: 'linkedin',
      jobId: '4000000001',
      meta: { model: 'fake-model', promptVersion: PROMPT_VERSION, analyzedAt: 1234, usage: { inputTokens: 1000, outputTokens: 300 } },
    });
  });
});

describe('checkExtraction', () => {
  it('marks quotes found in the posting as verified', () => {
    const a = checkExtraction(extraction(), POSTING_EN);
    expect(a.salary).toEqual({
      value: { min: 70000, max: 85000, currency: 'EUR', period: 'year' },
      quote: '70.000 – 85.000 € per year',
      verified: true,
    });
    expect(a.workplace).toMatchObject({ value: 'hybrid', detail: '2 office days per week', verified: true });
    expect(a.stack.map((s) => [s.value, s.requirement, s.verified])).toEqual([
      ['TypeScript', 'required', true],
      ['Kubernetes', 'nice_to_have', true],
    ]);
    expect(a.german.evidence).toEqual([{ quote: 'German is a plus', verified: true }]);
  });

  it('marks invented or translated quotes as unverified', () => {
    const a = checkExtraction(
      extraction({
        salary: { min: 90000, max: null, currency: 'EUR', period: 'year', quote: 'up to 90.000 €' },
        visaSponsorship: { value: 'offered', quote: 'We sponsor visas' },
      }),
      POSTING_EN,
    );
    expect(a.salary.verified).toBe(false);
    expect(a.visaSponsorship).toEqual({ value: 'offered', quote: 'We sponsor visas', verified: false });
  });

  it('marks fields without a quote as unverified', () => {
    expect(checkExtraction(extraction(), POSTING_EN).relocation).toEqual({ value: 'not_mentioned', quote: null, verified: false });
  });

  it('finds jargon in the posting itself, not in model output', () => {
    expect(checkExtraction(extraction(), POSTING_EN).jargon.map((j) => j.term)).toEqual(['m/w/d', 'unbefristet']);
  });

  it('detects the posting language', () => {
    expect(checkExtraction(extraction(), POSTING_EN).postingLanguage).toBe('en');
  });
});

describe('germanVerdict', () => {
  const found = () => true;

  it('keeps the model verdict for an English posting', () => {
    expect(germanVerdict({ requirement: 'none', level: null, evidence: [] }, 'en', found)).toEqual({
      requirement: 'none',
      level: null,
      evidence: [],
      rule: null,
    });
  });

  it('keeps "none" for a German posting that says German is not needed', () => {
    const quote = 'Deutschkenntnisse sind nicht erforderlich';
    const inPosting = (q: string) => q === quote;
    expect(germanVerdict({ requirement: 'none', level: null, evidence: [quote] }, 'de', inPosting)).toMatchObject({
      requirement: 'none',
      rule: null,
    });
    // Evidence that is not in the posting does not count.
    expect(germanVerdict({ requirement: 'none', level: null, evidence: ['made up'] }, 'de', inPosting)).toMatchObject({
      requirement: 'implicit',
    });
  });

  it('raises "none" to "implicit" when the posting is in German', () => {
    expect(germanVerdict({ requirement: 'none', level: null, evidence: [] }, 'de', found)).toMatchObject({
      requirement: 'implicit',
      rule: 'The posting is written in German.',
    });
  });

  it('never lowers an explicit requirement', () => {
    for (const requirement of ['required', 'nice_to_have', 'implicit'] as const) {
      expect(germanVerdict({ requirement, level: 'C1', evidence: [] }, 'de', found)).toMatchObject({ requirement });
    }
    expect(germanVerdict({ requirement: 'required', level: 'C1', evidence: [] }, 'de', found).rule).toBeNull();
  });

  it('gives the German posting as the reason for a model "implicit" without verified evidence', () => {
    const none = () => false;
    expect(germanVerdict({ requirement: 'implicit', level: null, evidence: [] }, 'de', found)).toMatchObject({
      requirement: 'implicit',
      rule: 'The posting is written in German.',
    });
    expect(germanVerdict({ requirement: 'implicit', level: null, evidence: ['made up'] }, 'de', none).rule).toBe('The posting is written in German.');
    // With a verified quote the quote is the reason; in an English posting there is no rule.
    expect(germanVerdict({ requirement: 'implicit', level: null, evidence: ['Kundenkontakt'] }, 'de', found).rule).toBeNull();
    expect(germanVerdict({ requirement: 'implicit', level: null, evidence: [] }, 'en', found).rule).toBeNull();
  });

  it('reads the level from a verified quote when the model reads it differently', () => {
    const quote = 'Sehr gute Deutsch- und Englischkenntnisse';
    expect(germanVerdict({ requirement: 'required', level: 'native', evidence: [quote] }, 'de', found)).toMatchObject({
      requirement: 'required',
      level: 'C1',
      rule: 'Read as C1 from "sehr gut".',
    });
    // Same level: no rule. Unverified quote or "none": the model's answer stays.
    expect(germanVerdict({ requirement: 'required', level: 'C1', evidence: [quote] }, 'de', found).rule).toBeNull();
    expect(germanVerdict({ requirement: 'required', level: 'native', evidence: [quote] }, 'de', () => false).level).toBe('native');
    expect(germanVerdict({ requirement: 'none', level: null, evidence: ['Deutsch B2 nicht erforderlich'] }, 'en', found).level).toBeNull();
  });
});

describe('checkExtraction: agency', () => {
  const AGENCY_POST = `Hays

Senior Java Developer (m/w/d)

Munich, Bavaria, Germany · 1 week ago · Over 100 applicants

About the job
Für unseren Kunden suchen wir einen Senior Java Developer.`;

  it('flags a known agency from LinkedIn\'s header even if the model says employer', () => {
    const a = checkExtraction(extraction({ company: 'Hays', hiringParty: { value: 'direct_employer', quote: null } }), AGENCY_POST);
    expect(a.agency).toMatchObject({ value: 'recruitment_agency', source: 'known_list', name: 'Hays' });
  });

  it("takes the model's verdict and checks its quote", () => {
    const text = AGENCY_POST.replace('Hays', 'Brightpath Personal GmbH');
    const a = checkExtraction(extraction({ hiringParty: { value: 'recruitment_agency', quote: 'Für unseren Kunden' } }), text);
    expect(a.agency).toEqual({ value: 'recruitment_agency', source: 'model', name: null, quote: 'Für unseren Kunden', verified: true });
  });
});
