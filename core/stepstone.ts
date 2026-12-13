// StepStone (stepstone.de). Job pages are server-rendered, one job per page;
// the search opens them in a new tab.
import { postedAgo, topCardText } from './site-text';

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

/** The text the model and the history see, in the shape of LinkedIn's top card (see `topCardText`). */
export function stepstoneText(page: StepStonePage, now: number): string {
  return topCardText({
    company: page.company,
    title: page.title,
    facts: page.facts.filter((f) => !SALARY_BUTTON.test(f.replace(/\s+/g, ' ').trim())),
    ago: postedAgo(page.online, page.datePosted, now),
    description: page.description,
  });
}
