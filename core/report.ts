import type { JobAnalysis } from './analysis';
import { blueCardThresholds } from './bluecard';
import { companyKey, type History, type JobRecord, recordKey, titleKey } from './history';
import { LEVELS, type Level, type Profile } from './profile';
import { yearlySalary } from './salary';
import type { Extraction } from './schema';
import { type Fit, scoreFit } from './score';
import { coveringSkill, skillKey } from './skills';

// The market report: what the jobs the user opened say about the market they
// are searching in. Pure code over data already in the browser (the history
// and the cached analyses): no API call, no crawling. The sample is the user's
// own search, so the report says how many jobs each number rests on.

/** One job in the report: its history record and its analysis, either can be missing. */
export type ReportJob = {
  key: string;
  record: JobRecord | null;
  analysis: JobAnalysis | null;
};

/** History records and cached analyses joined by `recordKey`. */
export function joinJobs(history: History, analyses: readonly JobAnalysis[]): ReportJob[] {
  const newest = new Map<string, JobAnalysis>();
  for (const a of analyses) {
    const key = recordKey(a);
    const old = newest.get(key);
    if (!old || a.meta.analyzedAt > old.meta.analyzedAt) newest.set(key, a);
  }
  const jobs: ReportJob[] = Object.entries(history).map(([key, record]) => ({ key, record, analysis: newest.get(key) ?? null }));
  // An analysis whose record is gone (the history is pruned first) still counts.
  for (const [key, analysis] of newest) if (!history[key]) jobs.push({ key, record: null, analysis });
  return jobs;
}

/** Fewer stated salaries than this: the report lists them instead of a median. */
export const MIN_FOR_MEDIAN = 3;
/** Fewer analysed jobs than this: the report says shares are still moving a lot. */
export const SMALL_SAMPLE = 10;
const TOP_SKILLS = 10;
const TOP_MISSING = 8;
const TOP_NAMES = 5;

type Count<K extends string> = Record<K, number>;
export type Named = { name: string; count: number };

export type MarketReport = {
  /** Jobs last opened at or after `since`; null: all time. */
  since: number | null;
  /** Jobs opened in the window, before merging reposts. */
  opened: number;
  /** Same title at the same company counted once: how many were merged away. */
  merged: number;
  /** Jobs with an analysis, after merging: the base of every share below. */
  analysed: number;
  applied: number;
  german: Count<Extraction['german']['requirement']> & {
    /** Levels asked for by jobs that require German, lowest first. */
    levels: { level: Level; count: number }[];
  };
  workplace: Count<Extraction['workplace']['value']>;
  seniority: Count<Extraction['seniority']['value']>;
  salary: {
    stated: number;
    /** One figure per job, per year in EUR, lowest first: the middle of the range, or its only end. */
    values: number[];
    median: number | null;
    /** Jobs whose whole stated range reaches the Blue Card threshold for IT jobs. */
    blueCard: { year: number; threshold: number; reached: number };
  };
  hiring: Count<Extraction['hiringParty']['value']> & { agencies: Named[] };
  visa: { offered: number; notOffered: number };
  relocation: { offered: number };
  /** Skills by the number of jobs that ask for them. */
  skills: (Named & { required: number })[];
  /** With a profile: must-have skills the user lacks, by the number of jobs. */
  missing: Named[] | null;
  /** With a profile: fit scores of the analysed jobs. */
  fit: { median: number; bands: Count<Fit['band']> } | null;
  /** Companies with the most jobs, after merging. */
  companies: Named[];
  /** Every job in the window, after merging: best fit first, or newest first without a profile. */
  rows: ReportRow[];
};

/** One line of the report's job table. Analysis fields are null for jobs not analysed. */
export type ReportRow = {
  key: string;
  url: string;
  title: string;
  company: string | null;
  lastSeenAt: number;
  /** Postings merged into this row: reposts, other cities. */
  postings: number;
  applied: boolean;
  german: Pick<Extraction['german'], 'requirement' | 'level'> | null;
  workplace: Extraction['workplace']['value'] | null;
  /** Per year in EUR, as in `salary.values`. */
  salary: number | null;
  agency: boolean | null;
  fit: number | null;
};

/** When the job was last opened; for analyses without a record, when it was analysed. */
const lastSeen = (j: ReportJob) => j.record?.lastSeenAt ?? j.analysis?.meta.analyzedAt ?? 0;

const companyOf = (j: ReportJob) => j.record?.company ?? j.analysis?.company ?? null;
const titleOf = (j: ReportJob) => j.record?.title ?? j.analysis?.title ?? null;

/**
 * The same title at the same company is one job for the market: reposts and
 * the same role posted for several cities. The newest analysed one stands for
 * the group; the group counts as applied if any of them was.
 */
function mergeReposts(jobs: ReportJob[]): { job: ReportJob; applied: boolean; postings: number }[] {
  const groups = new Map<string, ReportJob[]>();
  for (const j of jobs) {
    const company = companyKey(companyOf(j));
    const title = titleKey(titleOf(j));
    const key = company && title ? `${company}|${title}` : j.key;
    groups.set(key, [...(groups.get(key) ?? []), j]);
  }
  return [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) => Number(Boolean(b.analysis)) - Number(Boolean(a.analysis)) || lastSeen(b) - lastSeen(a));
    return { job: sorted[0]!, applied: group.some((j) => j.record?.appliedAt != null), postings: group.length };
  });
}

const zeros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Count<K>;

export function median(sorted: readonly number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Counts by display name, grouped by a key: "Node.js" and "NodeJS" are one skill. */
function tally() {
  const groups = new Map<string, { names: Map<string, number>; count: number; extra: number }>();
  return {
    add(key: string, name: string, extra = false) {
      const g = groups.get(key) ?? { names: new Map(), count: 0, extra: 0 };
      g.names.set(name, (g.names.get(name) ?? 0) + 1);
      g.count++;
      if (extra) g.extra++;
      groups.set(key, g);
    },
    /** Most first, then most `extra`; the spelling used most names the group. Then alphabetical, for a stable order. */
    top(n: number) {
      return [...groups.values()]
        .map((g) => ({
          name: [...g.names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
          count: g.count,
          extra: g.extra,
        }))
        .sort((a, b) => b.count - a.count || b.extra - a.extra || a.name.localeCompare(b.name))
        .slice(0, n);
    },
  };
}

export function marketReport(
  jobs: readonly ReportJob[],
  { profile = null, since = null, now = Date.now() }: { profile?: Profile | null; since?: number | null; now?: number } = {},
): MarketReport {
  const inWindow = jobs.filter((j) => since === null || lastSeen(j) >= since);
  const merged = mergeReposts(inWindow);
  const analysed = merged.flatMap(({ job }) => (job.analysis ? [job.analysis] : []));
  const fits = new Map<JobAnalysis, number>();

  const german = { ...zeros(['required', 'nice_to_have', 'implicit', 'none'] as const), levels: [] as { level: Level; count: number }[] };
  const levels = new Map<Level, number>();
  const workplace = zeros(['onsite', 'hybrid', 'remote', 'unspecified'] as const);
  const seniority = zeros(['intern', 'junior', 'mid', 'senior', 'lead', 'principal', 'unspecified'] as const);
  const hiring = zeros(['direct_employer', 'recruitment_agency', 'unspecified'] as const);
  const agencies = tally();
  const skills = tally();
  const missing = tally();
  const companies = tally();
  const values: number[] = [];
  const thresholds = blueCardThresholds(new Date(now).getFullYear());
  let blueCardReached = 0;
  const visa = { offered: 0, notOffered: 0 };
  const relocation = { offered: 0 };
  const scores: number[] = [];
  const bands = zeros(['strong', 'good', 'fair', 'weak'] as const);

  for (const a of analysed) {
    german[a.german.requirement]++;
    if (a.german.requirement === 'required' && a.german.level) levels.set(a.german.level, (levels.get(a.german.level) ?? 0) + 1);
    workplace[a.workplace.value]++;
    seniority[a.seniority.value]++;

    hiring[a.agency.value]++;
    if (a.agency.value === 'recruitment_agency') {
      const name = a.agency.name ?? a.company;
      if (name) agencies.add(companyKey(name) || name, name);
    }

    const yearly = salaryFigure(a);
    if (yearly) {
      values.push(yearly.figure);
      // "up to 85K" has no known bottom: it does not count as reaching.
      if (yearly.bottom !== null && yearly.bottom >= thresholds.shortage) blueCardReached++;
    }

    if (a.visaSponsorship.value === 'offered') visa.offered++;
    if (a.visaSponsorship.value === 'not_offered') visa.notOffered++;
    if (a.relocation.value === 'offered') relocation.offered++;

    // Once per job: a posting naming TypeScript twice still asks once.
    const seen = new Map<string, { name: string; required: boolean }>();
    for (const s of a.stack) {
      const key = skillKey(s.value);
      const old = seen.get(key);
      seen.set(key, { name: old?.name ?? s.value, required: Boolean(old?.required) || s.requirement === 'required' });
    }
    for (const [key, s] of seen) skills.add(key, s.name, s.required);

    if (profile) {
      for (const [key, s] of seen) if (s.required && !coveringSkill(s.name, profile.skills)) missing.add(key, s.name);
      const fit = scoreFit(a, profile);
      fits.set(a, fit.score);
      scores.push(fit.score);
      bands[fit.band]++;
    }
  }

  for (const { job } of merged) {
    const name = companyOf(job);
    if (name) companies.add(companyKey(name) || name, name);
  }

  const rows: ReportRow[] = merged.map(({ job, applied, postings }) => {
    const a = job.analysis;
    return {
      key: job.key,
      url: job.record?.url ?? a!.url,
      title: titleOf(job) ?? `Job ${job.key.split(':').at(-1)}`,
      company: companyOf(job),
      lastSeenAt: lastSeen(job),
      postings,
      applied,
      german: a ? { requirement: a.german.requirement, level: a.german.level } : null,
      workplace: a?.workplace.value ?? null,
      salary: a ? (salaryFigure(a)?.figure ?? null) : null,
      agency: a ? a.agency.value === 'recruitment_agency' : null,
      fit: a ? (fits.get(a) ?? null) : null,
    };
  });
  rows.sort((x, y) => (y.fit ?? -1) - (x.fit ?? -1) || y.lastSeenAt - x.lastSeenAt);

  german.levels = [...levels].map(([level, count]) => ({ level, count }));
  german.levels.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  values.sort((a, b) => a - b);
  scores.sort((a, b) => a - b);

  return {
    since,
    opened: inWindow.length,
    merged: inWindow.length - merged.length,
    analysed: analysed.length,
    applied: merged.filter((m) => m.applied).length,
    german,
    workplace,
    seniority,
    salary: {
      stated: values.length,
      values,
      median: values.length >= MIN_FOR_MEDIAN ? median(values) : null,
      blueCard: { year: thresholds.year, threshold: thresholds.shortage, reached: blueCardReached },
    },
    hiring: { ...hiring, agencies: agencies.top(TOP_NAMES).map(({ name, count }) => ({ name, count })) },
    visa,
    relocation,
    skills: skills.top(TOP_SKILLS).map(({ name, count, extra }) => ({ name, count, required: extra })),
    missing: profile ? missing.top(TOP_MISSING).map(({ name, count }) => ({ name, count })) : null,
    fit: profile && scores.length > 0 ? { median: median(scores)!, bands } : null,
    companies: companies.top(TOP_NAMES).map(({ name, count }) => ({ name, count })),
    rows,
  };
}

/** The range per year, and one figure for it: the middle, or its only end. */
function salaryFigure(a: JobAnalysis) {
  const yearly = yearlySalary(a.salary.value);
  return yearly && { ...yearly, figure: yearly.bottom === null ? yearly.top : (yearly.bottom + yearly.top) / 2 };
}
