import { agencyVerdict, type AgencyVerdict } from './agencies';
import { findJargon, type JargonHit } from './jargon';
import { detectLanguage, type PostingLanguage } from './language';
import { germanLevelInQuotes } from './levels';
import { parseJobHeader } from './linkedin';
import { maskContacts } from './mask';
import { quoteChecker } from './quotes';
import { ExtractionSchema, type Extraction } from './schema';
import type { LlmProvider, LlmUsage } from './llm/provider';
import { PROMPT_VERSION, SYSTEM_PROMPT, userPrompt } from './prompt';
import type { SeenJob } from './types';

/** A value from the posting and the text it was taken from. */
export type Quoted<T> = {
  value: T;
  quote: string | null;
  /** The quote was found in the posting. False also when there is no quote. */
  verified: boolean;
};

export type GermanVerdict = {
  requirement: Extraction['german']['requirement'];
  level: Extraction['german']['level'];
  evidence: { quote: string; verified: boolean }[];
  /** Why the verdict differs from what the model said, if it does. */
  rule: string | null;
};

/** Everything the side panel shows for one posting. */
export type JobAnalysis = {
  site: SeenJob['site'];
  jobId: string;
  url: string;
  title: string;
  company: string | null;
  /** Recruitment agency or the employer itself. */
  agency: AgencyVerdict;
  postingLanguage: PostingLanguage;
  seniority: Quoted<Extraction['seniority']['value']>;
  workplace: Quoted<Extraction['workplace']['value']> & { detail: string | null };
  location: Quoted<string | null>;
  contract: Quoted<Extraction['contract']['value']>;
  salary: Quoted<Omit<Extraction['salary'], 'quote'>>;
  stack: (Quoted<string> & { requirement: 'required' | 'nice_to_have' })[];
  german: GermanVerdict;
  english: Quoted<Extraction['english']['requirement']>;
  visaSponsorship: Quoted<Extraction['visaSponsorship']['value']>;
  relocation: Quoted<Extraction['relocation']['value']>;
  jargon: JargonHit[];
  meta: { model: string; promptVersion: number; analyzedAt: number; usage: LlmUsage };
};

/** Mask contacts, ask the model, then check its answer against the posting. */
export async function analyzeJob(job: SeenJob, provider: LlmProvider, now = Date.now()): Promise<JobAnalysis> {
  const text = maskContacts(job.text);
  const { output: extraction, usage } = await provider.extract({ system: SYSTEM_PROMPT, user: userPrompt(text), schema: ExtractionSchema });
  return {
    ...checkExtraction(extraction, text),
    site: job.site,
    jobId: job.jobId,
    url: job.url,
    meta: { model: provider.model, promptVersion: PROMPT_VERSION, analyzedAt: now, usage },
  };
}

/**
 * The deterministic half of the analysis: quote verification, the German rule
 * and jargon. `text` is the masked posting the model saw.
 */
export function checkExtraction(x: Extraction, text: string): Omit<JobAnalysis, 'site' | 'jobId' | 'url' | 'meta'> {
  const found = quoteChecker(text);
  const quoted = <T>(value: T, quote: string | null): Quoted<T> => ({ value, quote, verified: found(quote) });
  const postingLanguage = detectLanguage(text);

  return {
    title: x.title,
    company: x.company,
    // The header names the account that posted: the agency, for agency posts.
    agency: agencyVerdict(x.hiringParty, [parseJobHeader(text).company, x.company], found),
    postingLanguage,
    seniority: quoted(x.seniority.value, x.seniority.quote),
    workplace: { ...quoted(x.workplace.value, x.workplace.quote), detail: x.workplace.detail },
    location: quoted(x.location.value, x.location.quote),
    contract: quoted(x.contract.value, x.contract.quote),
    salary: quoted({ min: x.salary.min, max: x.salary.max, currency: x.salary.currency, period: x.salary.period }, x.salary.quote),
    stack: x.stack.map((s) => ({ ...quoted(s.name, s.quote), requirement: s.requirement })),
    german: germanVerdict(x.german, postingLanguage, found),
    english: quoted(x.english.requirement, x.english.quote),
    visaSponsorship: quoted(x.visaSponsorship.value, x.visaSponsorship.quote),
    relocation: quoted(x.relocation.value, x.relocation.quote),
    jargon: findJargon(text),
  };
}

/**
 * The model's German verdict, with one rule on top: a posting written in German
 * needs German even if it never says so. The rule only raises "none" to
 * "implicit"; it never overrules an explicit requirement the model found.
 * It also stays out when the posting says German is not needed: "none" then
 * comes with evidence, and that evidence must be found in the posting.
 * When the model says "implicit" itself for a German posting but cites nothing
 * found in it, the same rule is the reason shown.
 *
 * The level is read by code from the verified quotes when they state one
 * ("sehr gute Deutschkenntnisse" = C1): the model sometimes reads the same
 * wording as another level, and the level drives the fit score.
 */
export function germanVerdict(
  german: Extraction['german'],
  postingLanguage: PostingLanguage,
  found: (quote: string) => boolean,
): GermanVerdict {
  const evidence = german.evidence.map((quote) => ({ quote, verified: found(quote) }));
  const verified = evidence.filter((e) => e.verified);
  if ((german.requirement === 'none' || german.requirement === 'implicit') && postingLanguage === 'de' && verified.length === 0) {
    return { requirement: 'implicit', level: german.level, evidence, rule: 'The posting is written in German.' };
  }
  if (german.requirement !== 'none') {
    const stated = germanLevelInQuotes(verified.map((e) => e.quote));
    if (stated && stated.level !== german.level) {
      return { requirement: german.requirement, level: stated.level, evidence, rule: `Read as ${stated.level} from "${stated.phrase.toLowerCase()}".` };
    }
  }
  return { requirement: german.requirement, level: german.level, evidence, rule: null };
}
