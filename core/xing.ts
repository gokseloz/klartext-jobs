// XING (xing.com). Job pages are server-rendered, one job per page, and open
// without a login; the search opens them in a new tab. The interface is English
// or German, depending on the browser's language.
import { postedAgo, topCardText } from './site-text';

/** XING job ID from a job page URL: `/jobs/nuernberg-frontend-entwickler-158000001`. */
export function xingJobId(url: string): string | null {
  const { hostname, pathname } = new URL(url);
  if (hostname !== 'www.xing.com') return null;
  return pathname.match(/^\/jobs\/[^/]+-(\d{6,})\/?$/)?.[1] ?? null;
}

/** The job page without XING's tracking parameters (`?ijt=…`). */
export function xingJobUrl(url: string): string {
  const { origin, pathname } = new URL(url);
  return `${origin}${pathname}`;
}

/** What the content script reads from a XING job page. */
export type XingPage = {
  title: string;
  company: string;
  /** The header's lines as shown: industry, location, contract, salary, workplace, buttons. */
  header: string[];
  /** `jobLocation[].address.addressLocality` of the page's JobPosting JSON-LD. */
  locations: string[];
  /** `datePosted` of the JSON-LD, ISO 8601. */
  datePosted: string | null;
  /** The posting itself ("About this job"). */
  description: string;
};

const CONTRACT = /^(?:employment type|art der beschäftigung):\s*(.+)$/i;
const WORKPLACE = /^(on-site|vor ort|hybrid|remote|homeoffice)$/i;
// "€70,000 – €100,000 (employer salary)". XING's own estimate ("(XING estimate)")
// is not from the employer and is left out.
const EMPLOYER_SALARY = /^(.*\d.*?)\s*\((?:employer salary|unternehmensangabe)\)$/i;

/**
 * The header facts worth sending: locations, contract type, the employer's
 * salary and the workplace. Everything else in the header is XING's (industry,
 * salary estimate, "Last chance", buttons).
 */
export function xingFacts(page: Pick<XingPage, 'header' | 'locations'>): string[] {
  const lines = page.header.map((l) => l.replace(/\s+/g, ' ').trim());
  const first = (re: RegExp) => lines.map((l) => l.match(re)).find(Boolean)?.[1] ?? null;
  const locations = [...new Set(page.locations.map((l) => l.trim()).filter(Boolean))];
  return [locations.join(', '), first(CONTRACT), first(EMPLOYER_SALARY), first(WORKPLACE)].filter((f): f is string => Boolean(f));
}

/** The text the model and the history see, in the shape of LinkedIn's top card (see `topCardText`). */
export function xingText(page: XingPage, now: number): string {
  return topCardText({
    company: page.company,
    title: page.title,
    facts: xingFacts(page),
    ago: postedAgo(null, page.datePosted, now),
    description: page.description,
  });
}
