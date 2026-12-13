import { parseJobHeader } from './linkedin';
import { words } from './text';
import type { SeenJob } from './types';

// The user's own job history: which postings they opened, when, and which they
// applied to. Kept in the browser only. Pure functions: the background stores
// the result (lib/history-store.ts), the panel turns it into "seen before"
// notices.

export type JobRecord = {
  site: SeenJob['site'];
  jobId: string;
  url: string;
  /** From the job site's header, or the analysis when the header can't be read. */
  title: string | null;
  company: string | null;
  firstSeenAt: number;
  lastSeenAt: number;
  /** Openings at least VISIT_GAP apart count as separate visits. */
  visits: number;
  /** When the visit before the current one ended. null during the first visit. */
  previousVisitAt: number | null;
  appliedAt: number | null;
  /** LinkedIn said "Reposted" the last time the job was opened. */
  reposted: boolean;
  postedAgo: string | null;
};

/** By `recordKey`. */
export type History = Record<string, JobRecord>;

export const recordKey = (job: Pick<SeenJob, 'site' | 'jobId'>) => `${job.site}:${job.jobId}`;

/** LinkedIn reports a job again on every re-render: only a gap this long is a new visit. */
export const VISIT_GAP = 30 * 60_000;
/** Oldest records go first; applied ones are kept. ~300 bytes each. */
export const MAX_RECORDS = 3_000;

/** The history after the user opened `job` at `now`. */
export function recordSeen(history: History, job: SeenJob, now = job.seenAt): History {
  const key = recordKey(job);
  const header = parseJobHeader(job.text);
  const old = history[key];
  const newVisit = !old || now - old.lastSeenAt >= VISIT_GAP;
  const record: JobRecord = {
    site: job.site,
    jobId: job.jobId,
    url: job.url,
    title: header.title ?? old?.title ?? null,
    company: header.company ?? old?.company ?? null,
    firstSeenAt: old?.firstSeenAt ?? now,
    lastSeenAt: now,
    visits: (old?.visits ?? 0) + (newVisit ? 1 : 0),
    previousVisitAt: old ? (newVisit ? old.lastSeenAt : old.previousVisitAt) : null,
    appliedAt: old?.appliedAt ?? null,
    reposted: header.postedAgo ? header.reposted : (old?.reposted ?? false),
    postedAgo: header.postedAgo ?? old?.postedAgo ?? null,
  };
  return prune({ ...history, [key]: record });
}

/** Fills title and company from the analysis where LinkedIn's header had none. */
export function recordNames(history: History, key: string, names: { title: string; company: string | null }): History {
  const old = history[key];
  if (!old || (old.title && old.company)) return history;
  return { ...history, [key]: { ...old, title: old.title ?? (names.title || null), company: old.company ?? names.company } };
}

export function setApplied(history: History, key: string, appliedAt: number | null): History {
  const old = history[key];
  return old ? { ...history, [key]: { ...old, appliedAt } } : history;
}

function prune(history: History): History {
  const records = Object.entries(history);
  if (records.length <= MAX_RECORDS) return history;
  const dropping = records
    .filter(([, r]) => r.appliedAt === null)
    .sort(([, a], [, b]) => a.lastSeenAt - b.lastSeenAt)
    .slice(0, records.length - MAX_RECORDS)
    .map(([key]) => key);
  const pruned = { ...history };
  for (const key of dropping) delete pruned[key];
  return pruned;
}

// Legal forms and filler that differ between postings of the same company:
// "Brightwave SE" = "Brightwave", "Acme Mobility GmbH & Co. KG" = "Acme Mobility".
const LEGAL_FORMS = new Set(['gmbh', 'ag', 'se', 'kg', 'kgaa', 'co', 'mbh', 'ug', 'ev', 'inc', 'ltd', 'llc', 'plc', 'bv', 'nv', 'sa', 'sarl', 'group', 'gruppe', 'holding', 'germany', 'deutschland']);

// A tagline after a spaced dash or bar: "Acme – People and Technologies" = "Acme".
const TAGLINE = /\s+[-–—|]\s+.*$/;

/** Comparable company name, or "" if there is nothing left. */
export const companyKey = (name: string | null) =>
  name ? words(name.replace(TAGLINE, '')).filter((w) => !LEGAL_FORMS.has(w)).join(' ') : '';

// "(m/w/d)", "(all genders)", "(f/m/x)": German postings add them, reposts may not.
const GENDER_TAG = /\((?:[mwfdxi]\s*\/\s*)+[mwfdxi]\)|\(all genders\)|\(gn\)|\*\s*in\b/gi;

/** Comparable job title: "Senior Engineer (m/w/d)" = "Senior Engineer". */
export const titleKey = (title: string | null) => (title ? words(title.replace(GENDER_TAG, ' ')).join(' ') : '');

export type Notice = {
  kind: 'applied' | 'seen' | 'linkedinRepost' | 'otherSite' | 'repost' | 'appliedCompany' | 'seenCompany';
  /** warn: the user likely wants to know before going on. info: context. */
  tone: 'warn' | 'info';
  text: string;
  /** Other postings the notice is about, newest first. */
  jobs: { title: string; url: string; at: number }[];
};

const MAX_LISTED = 5;

const SITE_NAMES: Record<SeenJob['site'], string> = { linkedin: 'LinkedIn', stepstone: 'StepStone', xing: 'XING' };

/**
 * What the user should know about this job from their own history. `record` is
 * the job's own, already updated for the current visit.
 */
export function historyNotices(record: JobRecord, history: History): Notice[] {
  const notices: Notice[] = [];
  const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const listed = (rs: JobRecord[], at: (r: JobRecord) => number) =>
    rs
      .sort((a, b) => at(b) - at(a))
      .slice(0, MAX_LISTED)
      .map((r) => ({ title: r.title ?? `Job ${r.jobId}`, url: r.url, at: at(r) }));

  if (record.appliedAt !== null) {
    notices.push({ kind: 'applied', tone: 'warn', text: `You applied to this job on ${day(record.appliedAt)}.`, jobs: [] });
  } else if (record.previousVisitAt !== null) {
    const times = record.visits > 2 ? ` (${record.visits - 1} times)` : '';
    notices.push({ kind: 'seen', tone: 'info', text: `You opened this job before${times}, last on ${day(record.previousVisitAt)}.`, jobs: [] });
  }

  if (record.reposted && record.postedAgo) {
    notices.push({
      kind: 'linkedinRepost',
      tone: 'info',
      text: `Reposted ${record.postedAgo}: this job was online before. Often a sign it is hard to fill.`,
      jobs: [],
    });
  }

  const company = companyKey(record.company);
  if (!company) return notices;
  const others = Object.values(history).filter((r) => recordKey(r) !== recordKey(record) && companyKey(r.company) === company);

  const title = titleKey(record.title);
  const sameTitle = title ? others.filter((r) => titleKey(r.title) === title) : [];
  const rest = others.filter((r) => !sameTitle.includes(r));

  // Same title at the same company on another job site: the same job, not a new posting.
  const elsewhere = sameTitle.filter((r) => r.site !== record.site);
  if (elsewhere.length > 0) {
    const latest = (rs: JobRecord[], at: (r: JobRecord) => number) => rs.reduce((a, b) => (at(b) > at(a) ? b : a));
    const applied = elsewhere.filter((r) => r.appliedAt !== null);
    const appliedLast = applied.length > 0 ? latest(applied, (r) => r.appliedAt!) : null;
    const seenLast = latest(elsewhere, (r) => r.lastSeenAt);
    notices.push({
      kind: 'otherSite',
      tone: appliedLast ? 'warn' : 'info',
      text: appliedLast
        ? `You applied to this job on ${SITE_NAMES[appliedLast.site]} on ${day(appliedLast.appliedAt!)}.`
        : `You opened this job on ${SITE_NAMES[seenLast.site]} on ${day(seenLast.lastSeenAt)}.`,
      jobs: listed(elsewhere, (r) => r.appliedAt ?? r.lastSeenAt),
    });
  }

  // Same title at the same company under a new ID on the same site: posted again.
  const same = sameTitle.filter((r) => r.site === record.site);
  if (same.length > 0) {
    const applied = same.filter((r) => r.appliedAt !== null);
    notices.push({
      kind: 'repost',
      tone: applied.length > 0 ? 'warn' : 'info',
      text:
        applied.length > 0
          ? `Looks like a new posting of a job you applied to on ${day(applied[0]!.appliedAt!)}.`
          : `Same title at the same company as a job you opened on ${day(same[0]!.firstSeenAt)}: likely posted again.`,
      jobs: listed(same, (r) => r.appliedAt ?? r.firstSeenAt),
    });
  }

  const name = record.company!;
  const appliedThere = rest.filter((r) => r.appliedAt !== null);
  if (appliedThere.length > 0) {
    const n = appliedThere.length;
    notices.push({
      kind: 'appliedCompany',
      tone: 'warn',
      text: `You applied to ${n === 1 ? 'another job' : `${n} other jobs`} at ${name}.`,
      jobs: listed(appliedThere, (r) => r.appliedAt!),
    });
  }
  const seenThere = rest.filter((r) => r.appliedAt === null);
  if (seenThere.length > 0) {
    const n = seenThere.length;
    notices.push({
      kind: 'seenCompany',
      tone: 'info',
      text: `You opened ${n === 1 ? 'another job' : `${n} other jobs`} at ${name}.`,
      jobs: listed(seenThere, (r) => r.lastSeenAt),
    });
  }
  return notices;
}
