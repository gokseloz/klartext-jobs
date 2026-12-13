// Shared by the job sites that load each job as its own page (StepStone, XING):
// their text is written in the shape of LinkedIn's top card, so `parseJobHeader`
// reads every site the same way.

const MAX_TEXT_CHARS = 20_000;

/**
 * The text the model and the history see: company, title, then the header facts
 * and the posting age joined by " · ", a blank line and the description.
 */
export function topCardText(job: { company: string; title: string; facts: string[]; ago: string | null; description: string }): string {
  const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
  const facts = job.facts.map(oneLine).filter(Boolean);
  const description = job.description
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return [oneLine(job.company), oneLine(job.title), [...facts, ...(job.ago ? [job.ago] : [])].join(' · '), '', description]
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
 * Posting age in LinkedIn's English form ("3 days ago"): from the text the site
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

/** The page's JobPosting JSON-LD, or null. Other scripts and broken JSON are skipped. */
export function jobPostingJsonLd(scripts: Iterable<{ textContent: string | null }>): Record<string, unknown> | null {
  for (const script of scripts) {
    try {
      const data = JSON.parse(script.textContent ?? '');
      if (data?.['@type'] === 'JobPosting') return data;
    } catch {
      // Not ours to fix: skip it.
    }
  }
  return null;
}
