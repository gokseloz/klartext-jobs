import type { Extraction } from './schema';
import { words } from './text';

// Recruitment and staffing agencies active in Germany's tech market. A posting
// from one of them is an agency posting whatever its text says: agencies often
// write "we" for their client. The model catches the agencies missing here
// ("our client", "unser Kunde", "Arbeitnehmerüberlassung").
//
// IT consultancies that hire for themselves and staff their own people on
// client projects (msg, Accenture, Capgemini) are employers, not agencies.
export const KNOWN_AGENCIES = [
  'Hays',
  'Michael Page',
  'Page Personnel',
  'Robert Half',
  'Randstad',
  'GULP',
  'Adecco',
  'Manpower',
  'ManpowerGroup',
  'Experis',
  'Akkodis',
  'Modis',
  'Harvey Nash',
  'Austin Fraser',
  'Computer Futures',
  'Progressive Recruitment',
  'Huxley',
  'Real Staffing',
  'Nigel Frank',
  'Jefferson Frank',
  'Mason Frank',
  'Venquis',
  'Darwin Recruitment',
  'Amoria Bond',
  'Templeton & Partners',
  'Opus Recruitment Solutions',
  'Hamilton Barnes',
  'Orizon',
  'Persona service',
  'DIS AG',
  'Westhouse',
  'SOLCOM',
  'Avantgarde Experts',
  'Kelly Services',
  'TEKsystems',
  'Aerotek',
] as const;

const AGENCY_WORDS = KNOWN_AGENCIES.map((name) => words(name));

/** The known agency in a company name, e.g. "Hays" in "Hays AG – Talent Solutions". */
export function knownAgency(company: string | null): string | null {
  if (!company) return null;
  const w = words(company);
  // All words of the agency name, in a row: "Page" alone is not Michael Page.
  const i = AGENCY_WORDS.findIndex((a) => w.some((_, start) => a.every((x, k) => w[start + k] === x)));
  return i === -1 ? null : KNOWN_AGENCIES[i]!;
}

export type AgencyVerdict = {
  value: Extraction['hiringParty']['value'];
  /** Which part decided: the list wins over the model. */
  source: 'known_list' | 'model';
  /** The agency name, when it is on the list. */
  name: string | null;
  quote: string | null;
  verified: boolean;
};

/**
 * Agency or direct employer: the list first, then the model. The company names
 * checked are LinkedIn's (the account that posted) and the model's.
 */
export function agencyVerdict(
  hiringParty: Extraction['hiringParty'],
  companies: (string | null)[],
  found: (quote: string | null) => boolean,
): AgencyVerdict {
  const name = companies.map(knownAgency).find(Boolean) ?? null;
  const { value, quote } = hiringParty;
  if (name) {
    return { value: 'recruitment_agency', source: 'known_list', name, quote: value === 'recruitment_agency' ? quote : null, verified: true };
  }
  // "Employer" needs no proof, most postings never say it. "Agency" without a
  // quote found in the posting is flagged.
  const verified = quote === null ? value !== 'recruitment_agency' : found(quote);
  return { value, source: 'model', name: null, quote, verified };
}
