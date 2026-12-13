/**
 * LinkedIn job ID from a page URL, or null if the page shows no single job.
 *
 * Covers the places a job opens:
 * - search split view: `/jobs/search-results/?currentJobId=4498891475`
 *   (also the older `/jobs/search/` and `/jobs/collections/`)
 * - job page: `/jobs/view/4498891475/` or `/jobs/view/some-title-4498891475/`
 */
export function jobIdFromUrl(url: string): string | null {
  const { pathname, searchParams } = new URL(url);
  if (!pathname.startsWith('/jobs/')) return null;

  const current = searchParams.get('currentJobId');
  if (current && /^\d+$/.test(current)) return current;

  return pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1] ?? null;
}

/** Canonical job URL, without LinkedIn's tracking parameters. */
export const jobUrl = (jobId: string) => `https://www.linkedin.com/jobs/view/${jobId}/`;

/** What LinkedIn's top card says, read without the LLM. */
export type JobHeader = {
  company: string | null;
  title: string | null;
  /** "5 days ago", as LinkedIn wrote it. */
  postedAgo: string | null;
  /** LinkedIn says "Reposted" instead of "Posted". */
  reposted: boolean;
};

const AGO = /^(?:(re)?posted )?(\d+ (?:minute|hour|day|week|month|year)s? ago)$/i;

/**
 * The top card of the job pane: company, title, then one line like
 * "Nuremberg, Bavaria, Germany · Reposted 5 days ago · 19 people clicked apply".
 * Returns nulls for anything that doesn't have this shape, so a LinkedIn
 * redesign makes the header unknown instead of wrong. StepStone's and XING's
 * text is written in the same shape (see `topCardText`).
 */
export function parseJobHeader(text: string): JobHeader {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i]!.split(' · ').map((p) => p.trim());
    const ago = parts.map((p) => p.match(AGO)).find(Boolean);
    if (!ago) continue;
    const named = i === 2;
    return {
      company: named ? lines[0]! : null,
      title: named ? lines[1]! : null,
      postedAgo: ago[2]!,
      reposted: Boolean(ago[1]),
    };
  }
  return { company: null, title: null, postedAgo: null, reposted: false };
}

// LinkedIn's own widgets inside the job pane, as lines of text. Removing them
// keeps recruiter names (personal data) and upsell text away from the model.
const WIDGET_LINES = [
  /^apply$/i,
  /^easy apply$/i,
  /^save$/i,
  /^message$/i,
  /^show all$/i,
  /^responses managed off linkedin$/i,
  /^your profile and resume match/i,
  /^show match details$/i,
  /^beta • is this information helpful\?$/i,
  /^see how you compare to/i,
  /^access exclusive applicant insights/i,
  /^activate premium/i,
  /^use ai to assess how you fit$/i,
  /^get ai-powered advice on this job/i,
  /^try premium/i,
];
// A widget that lists people: from its heading to its "Show all" link, or to
// "Job poster" when it shows one person. The description heading also ends it:
// people widgets sit in the top card, never in the description.
const PEOPLE_HEADINGS = /^(meet the hiring team|people you can reach out to)$/i;
const PEOPLE_END = /^(show all|job poster)$/i;
const DESCRIPTION_START = /^about the job$/i;
const MAX_PEOPLE_LINES = 20;

/** Job pane text without LinkedIn's widgets: hiring team, Premium upsell, buttons. */
export function stripLinkedInWidgets(text: string): string {
  const lines = text.split('\n');
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (PEOPLE_HEADINGS.test(line)) {
      const window = lines.slice(i + 1, i + 1 + MAX_PEOPLE_LINES).map((l) => l.trim());
      const end = window.findIndex((l) => PEOPLE_END.test(l) || DESCRIPTION_START.test(l));
      if (end !== -1) {
        // Drop through "Show all" / "Job poster", but keep "About the job".
        i += DESCRIPTION_START.test(window[end]!) ? end : end + 1;
        continue;
      }
    }
    if (WIDGET_LINES.some((re) => re.test(line))) continue;
    kept.push(lines[i]!);
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
