// Writes demo/data.json: the saved jobs the static demo page renders.
//
//   npx tsx scripts/demo-data.ts eval/runs/<run>
//
// Postings are synthetic eval cases (eval/cases.ts). Analyses are real model
// output from an eval run (variant `off`, rep 1): the demo shows what the
// extension shows, without an API call. The history around them (visits, an
// application, a repost) is made up here, relative to a fixed DEMO_NOW.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { germanVerdict, type JobAnalysis } from '../core/analysis';
import { maskContacts } from '../core/mask';
import { quoteChecker } from '../core/quotes';
import type { History, JobRecord } from '../core/history';
import { PROMPT_VERSION } from '../core/prompt';
import { CASES } from '../eval/cases';
import { DEMO_NOW, type DemoData, demoUrl } from '../demo/data';

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

/** Cases in the demo, first one opened by default. `ago`: days since last opened. */
const JOBS: { id: string; ago: number; history?: Partial<JobRecord> & { firstAgo?: number; appliedAgo?: number; previousAgo?: number } }[] = [
  { id: 'en-fluent-german', ago: 0 },
  { id: 'en-german-von-vorteil', ago: 0.2, history: { visits: 3, firstAgo: 9, previousAgo: 2 } },
  { id: 'salary-k-range', ago: 1 },
  { id: 'en-no-german-visa', ago: 3, history: { appliedAgo: 3, firstAgo: 6, visits: 2, previousAgo: 6 } },
  { id: 'remote-germany-only', ago: 2, history: { reposted: true, postedAgo: '1 week ago' } },
  { id: 'agency-our-client-en', ago: 4 },
  { id: 'de-implicit', ago: 5 },
  { id: 'chip-onsite-desc-remote', ago: 6 },
  { id: 'header-salary-chip', ago: 8 },
  { id: 'injection', ago: 9 },
  { id: 'en-implicit-clients', ago: 11 },
  { id: 'principal-title', ago: 13 },
  { id: 'tech-lead', ago: 15 },
  { id: 'agency-fixed-term', ago: 18 },
  { id: 'german-b2-cefr', ago: 21 },
  { id: 'held-out-de-english-workplace', ago: 26 },
];

/**
 * Jobs opened without an analysis (auto-analysis was off): they only make the
 * notices on the jobs above.
 */
const HISTORY_ONLY: (Pick<JobRecord, 'jobId' | 'title' | 'company'> & { firstAgo: number; appliedAgo?: number })[] = [
  // "You applied to another job at Nordlicht Logistics GmbH."
  { jobId: 'nordlicht-platform', title: 'Platform Engineer (m/w/d)', company: 'Nordlicht Logistics GmbH', firstAgo: 14, appliedAgo: 12 },
  // "Same title at the same company … likely posted again."
  { jobId: 'sparrow-backend-old', title: 'Backend Engineer (Go)', company: 'Sparrow Payments', firstAgo: 24 },
];

const run = process.argv[2];
if (!run) {
  console.error('Usage: npx tsx scripts/demo-data.ts eval/runs/<run>');
  process.exit(1);
}

type Result = { variant: string; rep: number; caseId: string; set: string; analysis?: JobAnalysis };
const results = readFileSync(join(run, 'results.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line) as Result);

const at = (daysAgo: number) => DEMO_NOW - Math.round(daysAgo * DAY);
const history: History = {};
const analyses: JobAnalysis[] = [];
const postings: Record<string, string> = {};

for (const { id, ago, history: h = {} } of JOBS) {
  const c = CASES.find((x) => x.id === id);
  const result = results.find((r) => r.caseId === id && r.set === 'synthetic' && r.variant === 'off' && r.rep === 1);
  if (!c || !result?.analysis) throw new Error(`${id}: no case or no analysis in ${run}`);
  if (result.analysis.meta.promptVersion !== PROMPT_VERSION) throw new Error(`${run} is prompt v${result.analysis.meta.promptVersion}, the extension is v${PROMPT_VERSION}`);

  const lastSeenAt = at(ago) - HOUR;
  const { firstAgo, appliedAgo, previousAgo, ...rest } = h;
  const record: JobRecord = {
    site: 'linkedin',
    jobId: id,
    url: demoUrl(id),
    title: result.analysis.title,
    company: result.analysis.company,
    firstSeenAt: firstAgo !== undefined ? at(firstAgo) : lastSeenAt,
    lastSeenAt,
    visits: 1,
    previousVisitAt: previousAgo !== undefined ? at(previousAgo) : null,
    appliedAt: appliedAgo !== undefined ? at(appliedAgo) + 2 * HOUR : null,
    reposted: false,
    postedAgo: null,
    ...rest,
  };
  history[`linkedin:${id}`] = record;
  // The German rule is code: apply the current one to the model's saved verdict.
  const a = result.analysis;
  const found = quoteChecker(maskContacts(c.text));
  const german = germanVerdict({ requirement: a.german.requirement, level: a.german.level, evidence: a.german.evidence.map((e) => e.quote) }, a.postingLanguage, found);
  // The pre-rule verdict is lost when the rule raised "none": keep the saved one then.
  analyses.push({
    ...a,
    german: a.german.rule ? a.german : german,
    jobId: id,
    url: record.url,
    meta: { ...a.meta, analyzedAt: record.firstSeenAt },
  });
  postings[id] = c.text;
}

for (const { firstAgo, appliedAgo, ...r } of HISTORY_ONLY) {
  history[`linkedin:${r.jobId}`] = {
    site: 'linkedin',
    url: demoUrl(r.jobId),
    firstSeenAt: at(firstAgo),
    lastSeenAt: at(firstAgo),
    visits: 1,
    previousVisitAt: null,
    appliedAt: appliedAgo !== undefined ? at(appliedAgo) : null,
    reposted: false,
    postedAgo: null,
    ...r,
  };
}

const data: DemoData = { run: run.split('/').filter(Boolean).at(-1)!, history, analyses, postings };
const out = join(import.meta.dirname, '../demo/data.json');
writeFileSync(out, `${JSON.stringify(data, null, 1)}\n`);
console.log(`${analyses.length} jobs, ${Object.keys(history).length} history records → demo/data.json`);
