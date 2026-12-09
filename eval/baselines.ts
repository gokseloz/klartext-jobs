// Two fake providers that test the eval itself, for free:
// - oracle: answers with the expected values. Must score 100%, or the grader
//   or a case is broken.
// - null: answers "unknown" everywhere. Shows what a model that says nothing
//   would score, so the real numbers can be read against it.
import type { LlmProvider } from '../core/llm/provider';
import type { Extraction } from '../core/schema';
import type { EvalCase } from './cases';

const first = <T>(value: T | T[] | undefined): T | undefined => (Array.isArray(value) ? value[0] : value);

export function nullExtraction(): Extraction {
  return {
    title: '',
    company: null,
    hiringParty: { value: 'unspecified', quote: null },
    seniority: { value: 'unspecified', quote: null },
    workplace: { value: 'unspecified', detail: null, quote: null },
    location: { value: null, quote: null },
    contract: { value: 'unspecified', quote: null },
    salary: { min: null, max: null, currency: null, period: null, quote: null },
    stack: [],
    german: { requirement: 'none', level: null, evidence: [] },
    english: { requirement: 'none', quote: null },
    visaSponsorship: { value: 'not_mentioned', quote: null },
    relocation: { value: 'not_mentioned', quote: null },
  };
}

export function oracleExtraction({ expect: e }: EvalCase): Extraction {
  const x = nullExtraction();
  const skill = (aliases: string, requirement: 'required' | 'nice_to_have') => ({ name: aliases.split('|')[0]!, requirement, quote: null });
  return {
    ...x,
    company: e.company ?? null,
    hiringParty: { value: e.hiringParty ?? 'unspecified', quote: null },
    seniority: { value: first(e.seniority) ?? 'unspecified', quote: null },
    workplace: { value: first(e.workplace) ?? 'unspecified', detail: null, quote: null },
    location: { value: e.location?.[0] ?? null, quote: null },
    contract: { value: first(e.contract) ?? 'unspecified', quote: null },
    salary: e.salary
      ? { min: e.salary.min, max: e.salary.max, currency: e.salary.currency ?? null, period: e.salary.period ?? null, quote: null }
      : x.salary,
    stack: [
      ...(e.stack?.required ?? []).map((s) => skill(s, 'required')),
      ...(e.stack?.niceToHave ?? []).map((s) => skill(s, 'nice_to_have')),
    ],
    german: { requirement: e.german?.requirement ?? 'none', level: first(e.german?.level) ?? null, evidence: e.german?.evidence ? [e.german.evidence] : [] },
    english: { requirement: first(e.english) ?? 'none', quote: null },
    visaSponsorship: { value: e.visaSponsorship ?? 'not_mentioned', quote: null },
    relocation: { value: e.relocation ?? 'not_mentioned', quote: null },
  };
}

/** A provider that answers each case from a function, without the network. */
export function fakeProvider(model: string, answer: (user: string) => Extraction): LlmProvider {
  return {
    model,
    // Only ever asked for job extractions, so the cast holds.
    extract: async <T>({ user }: { user: string }) => ({ output: answer(user) as T, usage: { inputTokens: 0, outputTokens: 0 }, servedModel: model }),
  };
}
