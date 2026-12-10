// StepStone (stepstone.de). Job pages are server-rendered, one job per page;
// the search opens them in a new tab.

/** StepStone job ID from a job page URL: `/stellenangebote--<slug>--14858099-inline.html`. */
export function stepstoneJobId(url: string): string | null {
  const { hostname, pathname } = new URL(url);
  if (hostname !== 'www.stepstone.de') return null;
  return pathname.match(/^\/stellenangebote--.+--(\d+)(?:-inline)?\.html$/)?.[1] ?? null;
}

/** The job page without StepStone's tracking parameters (`?rltr=…`). */
export function stepstoneJobUrl(url: string): string {
  const { origin, pathname } = new URL(url);
  return `${origin}${pathname}`;
}

/** What the content script reads from a StepStone job page. */
export type StepStonePage = {
  title: string;
  company: string;
  /** Header facts in StepStone's words: location, contract type, work type, salary. */
  facts: string[];
  /** "Erschienen: vor 3 Tagen". */
  online: string | null;
  /** `datePosted` of the page's JobPosting JSON-LD, ISO 8601. */
  datePosted: string | null;
  /** The posting's own sections, without StepStone's salary estimate and commute widget. */
  description: string;
};

// StepStone's salary estimate button, not a salary from the employer.
const SALARY_BUTTON = /^(gehalt anzeigen|show salary)$/i;
const MAX_TEXT_CHARS = 20_000;

/**
 * The text the model and the history see. The first three lines have the shape
 * of LinkedIn's top card (company, title, then facts and posting age joined by
 * " · "), so `parseJobHeader` reads both sites.
 */
export function stepstoneText(page: StepStonePage, now: number): string {
  const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
  const facts = page.facts.map(oneLine).filter((f) => f && !SALARY_BUTTON.test(f));
  const ago = postedAgo(page.online, page.datePosted, now);
  const description = page.description
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return [oneLine(page.company), oneLine(page.title), [...facts, ...(ago ? [ago] : [])].join(' · '), '', description]
    .join('\n')
    .slice(0, MAX_TEXT_CHARS);
}

const GERMAN_UNITS: Record<string, string> = {
  minute: 'minute', minuten: 'minute',
  stunde: 'hour', stunden: 'hour',
  tag: 'day', tagen: 'day',
  woche: 'week', wochen: 'week',
  monat: 'month', monaten: 'month',
  jahr: 'year', jahren: 'year',
};
const GERMAN_AGO = /^(?:erschienen:\s*)?vor (\d+|einer|einem) (\p{L}+)$/iu;
const ENGLISH_AGO = /^(?:published:\s*)?(\d+) (minute|hour|day|week|month|year)s? ago$/i;

/**
 * Posting age in LinkedIn's English form ("3 days ago"): from the text StepStone
 * shows, or from the JSON-LD date when that text has another shape.
 */
export function postedAgo(online: string | null, datePosted: string | null, now: number): string | null {
  const text = online?.replace(/\s+/g, ' ').trim() ?? '';
  const de = text.match(GERMAN_AGO);
  const deUnit = de && GERMAN_UNITS[de[2]!.toLowerCase()];
  if (de && deUnit) return ago(/^\d+$/.test(de[1]!) ? Number(de[1]) : 1, deUnit);
  const en = text.match(ENGLISH_AGO);
  if (en) return ago(Number(en[1]), en[2]!.toLowerCase());

  const posted = datePosted ? Date.parse(datePosted) : NaN;
  if (Number.isNaN(posted) || posted > now) return null;
  const hours = Math.floor((now - posted) / 3_600_000);
  const days = Math.floor(hours / 24);
  if (hours < 1) return ago(Math.max(1, Math.floor((now - posted) / 60_000)), 'minute');
  if (days < 1) return ago(hours, 'hour');
  if (days < 7) return ago(days, 'day');
  if (days < 30) return ago(Math.floor(days / 7), 'week');
  if (days < 365) return ago(Math.floor(days / 30), 'month');
  return ago(Math.floor(days / 365), 'year');
}

const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
