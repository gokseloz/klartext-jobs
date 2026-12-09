import { z } from 'zod';

// What the LLM returns for one job posting. Structured outputs constrain the
// response to this schema, so every field is required and "unknown" is an
// explicit value (null or an enum member), never a missing key.
//
// Every claim carries a `quote`: text copied from the posting. The quote is
// checked against the source in code (see quotes.ts), because the Citations API
// can't be combined with structured outputs.

const quote = z
  .string()
  .nullable()
  .describe(
    'Exact text copied from the posting that supports the value, in the posting\'s own language. Copy it character for character, at most ~200 characters. null if the posting says nothing about it.',
  );

export const Seniority = z.enum(['intern', 'junior', 'mid', 'senior', 'lead', 'principal', 'unspecified']);
export const Workplace = z.enum(['onsite', 'hybrid', 'remote', 'unspecified']);
export const Contract = z.enum(['permanent', 'fixed_term', 'freelance', 'internship', 'working_student', 'unspecified']);
export const SalaryPeriod = z.enum(['year', 'month', 'hour']);
export const GermanRequirement = z.enum(['required', 'nice_to_have', 'implicit', 'none']);
export const LanguageLevel = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native']);
export const EnglishRequirement = z.enum(['required', 'nice_to_have', 'none']);
export const Support = z.enum(['offered', 'not_offered', 'not_mentioned']);
export const HiringParty = z.enum(['direct_employer', 'recruitment_agency', 'unspecified']);

export const ExtractionSchema = z.object({
  title: z.string().describe('Job title as written in the posting.'),
  company: z.string().nullable().describe('Hiring company. For agency postings, the agency name.'),
  hiringParty: z.object({
    value: HiringParty.describe(
      'Who posted the job: the employer itself, or a recruitment or staffing agency hiring for a client.',
    ),
    quote,
  }),
  seniority: z.object({ value: Seniority, quote }),
  workplace: z.object({
    value: Workplace,
    detail: z
      .string()
      .nullable()
      .describe('Short English note on the arrangement, e.g. "2 office days per week", "remote within Germany only". null if nothing beyond the type.'),
    quote,
  }),
  location: z.object({
    value: z.string().nullable().describe('City or region, e.g. "Nuremberg" or "Munich, Germany".'),
    quote,
  }),
  contract: z.object({ value: Contract, quote }),
  salary: z.object({
    min: z.number().nullable().describe('Lower bound as a plain number, e.g. 65000 for "65k". null if not stated.'),
    max: z.number().nullable().describe('Upper bound as a plain number. For "up to 85K", min is null and max is 85000.'),
    currency: z.string().nullable().describe('ISO code, e.g. "EUR".'),
    period: SalaryPeriod.nullable(),
    quote,
  }),
  stack: z
    .array(
      z.object({
        name: z.string().describe('Technology, tool or skill, e.g. "TypeScript", "AWS", "Kubernetes".'),
        requirement: z.enum(['required', 'nice_to_have']),
        quote,
      }),
    )
    .describe('Technical skills the posting asks for. Leave out soft skills and spoken languages.'),
  german: z.object({
    requirement: GermanRequirement,
    level: LanguageLevel.nullable().describe('Required or preferred German level, if stated or clearly implied.'),
    evidence: z
      .array(z.string())
      .describe('Exact quotes from the posting that support the requirement. Empty if there are none.'),
  }),
  english: z.object({ requirement: EnglishRequirement, quote }),
  visaSponsorship: z.object({ value: Support, quote }),
  relocation: z.object({ value: Support, quote }),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
