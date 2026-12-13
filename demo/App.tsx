import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import { JobCard } from '@/components/JobCard';
import { MarketReport } from '@/components/MarketReport';
import { Notices } from '@/components/Notices';
import type { JobAnalysis } from '@/core/analysis';
import { type History, historyNotices, setApplied } from '@/core/history';
import { maskContacts } from '@/core/mask';
import { LEVELS, type Level, type Profile } from '@/core/profile';
import { joinJobs, marketReport } from '@/core/report';
import { scoreFit } from '@/core/score';
import { DEMO_NOW, DEMO_PROFILE, type DemoData } from './data';
import saved from './data.json';

// The static demo: the extension's own components (card, fit score, notices,
// market report) over saved analyses of synthetic postings. No extension APIs,
// no API key, no network: everything below is computed in the page, the way the
// side panel computes it.

const data = saved as DemoData;
const REPO = 'https://github.com/gokseloz/klartext-jobs';
const DAY = 24 * 60 * 60_000;
const PERIODS = [
  { id: 'all', label: 'All time', days: null },
  { id: '30', label: 'Last 30 days', days: 30 },
  { id: '7', label: 'Last 7 days', days: 7 },
] as const;
const FIRST = data.analyses[0]!.jobId;

type View = { job: string; report: boolean };

const readUrl = (): View => {
  const params = new URLSearchParams(location.search);
  const job = params.get('job');
  return { job: job && data.postings[job] ? job : FIRST, report: params.has('report') };
};

const writeUrl = ({ job, report }: View) => {
  const url = report ? '?report' : job === FIRST ? location.pathname : `?job=${encodeURIComponent(job)}`;
  history.pushState(null, '', url);
};

export default function App() {
  const [view, setView] = useState(readUrl);
  // "Mark as applied" works in the demo, in memory.
  const [jobHistory, setJobHistory] = useState<History>(data.history);
  const [profile, setProfile] = useState<Profile>(DEMO_PROFILE);
  // A notice links to a job the demo has no card for: say so instead of leaving the page.
  const [noCard, setNoCard] = useState<string | null>(null);

  useEffect(() => {
    const onPop = () => setView(readUrl());
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const go = (next: View) => {
    setView(next);
    setNoCard(null);
    writeUrl(next);
    scrollTo({ top: 0 });
  };

  // Links in the notices and the report table point at `?job=…`: open the job here.
  const onClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    const job = a && new URL(a.href).searchParams.get('job');
    if (!job || a.origin !== location.origin || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (data.postings[job]) go({ job, report: false });
    else setNoCard(jobHistory[`linkedin:${job}`]?.title ?? job);
  };

  const fits = useMemo(() => new Map(data.analyses.map((a) => [a.jobId, scoreFit(a, profile)])), [profile]);

  return (
    <div className="demo" onClick={onClick}>
      <header className="demo-header">
        <div className="demo-title">
          <h1>Klartext Jobs</h1>
          <p>German job ads, decoded. A Chrome extension for internationals job hunting in Germany.</p>
        </div>
        <nav className="demo-tabs" aria-label="View">
          <button aria-pressed={!view.report} onClick={() => go({ ...view, report: false })}>
            Side panel
          </button>
          <button aria-pressed={view.report} onClick={() => go({ ...view, report: true })}>
            Market report
          </button>
          <a href={REPO}>GitHub</a>
        </nav>
      </header>

      <p className="demo-note small">
        <strong>Demo:</strong> {data.analyses.length} made-up postings from the{' '}
        <a href={`${REPO}/blob/main/eval/README.md`}>eval set</a>, analysed by Claude Haiku 5.5 with the extension's own
        prompt and saved. The score, notices and report are computed in this page, like in the extension. No API key, no
        LinkedIn.
      </p>

      <ProfileBar profile={profile} onChange={setProfile} />

      {view.report ? (
        <Report history={jobHistory} profile={profile} />
      ) : (
        <JobView
          jobId={view.job}
          fits={fits}
          history={jobHistory}
          noCard={noCard}
          onPick={(job) => go({ job, report: false })}
          onApplied={(applied) => setJobHistory((h) => setApplied(h, `linkedin:${view.job}`, applied ? DEMO_NOW : null))}
        />
      )}

      <footer className="demo-footer small muted">
        Postings, companies and the profile are made up. Analyses from eval run {data.run} (prompt v
        {data.analyses[0]!.meta.promptVersion}). <a href={REPO}>Source on GitHub</a>.
      </footer>
    </div>
  );
}

/** The demo profile, with the two settings that move the score the most. */
function ProfileBar({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  return (
    <section className="demo-profile small" aria-label="Demo profile">
      <span>
        <strong>Scored against a demo profile:</strong> senior full-stack, {profile.yearsOfExperience} years,{' '}
        {profile.skills.slice(0, 6).join(', ')} …, wants hybrid or remote from Nuremberg or Munich, at least €70k.
      </span>
      <label>
        German{' '}
        <select value={profile.german ?? ''} onChange={(e) => onChange({ ...profile, german: (e.target.value || null) as Level | null })}>
          <option value="">none</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

type JobViewProps = {
  jobId: string;
  fits: Map<string, ReturnType<typeof scoreFit>>;
  history: History;
  noCard: string | null;
  onPick: (jobId: string) => void;
  onApplied: (applied: boolean) => void;
};

function JobView({ jobId, fits, history, noCard, onPick, onApplied }: JobViewProps) {
  const analysis = data.analyses.find((a) => a.jobId === jobId)!;
  const record = history[`linkedin:${jobId}`] ?? null;
  const notices = record ? historyNotices(record, history) : [];
  const posting = data.postings[jobId]!;

  return (
    <div className="demo-grid">
      <nav className="demo-jobs" aria-label="Jobs">
        <h3>Jobs ({data.analyses.length})</h3>
        <ul>
          {data.analyses.map((a) => (
            <li key={a.jobId}>
              <button aria-current={a.jobId === jobId} onClick={() => onPick(a.jobId)}>
                <span className={`demo-score band-${fits.get(a.jobId)!.band}`}>{fits.get(a.jobId)!.score}</span>
                <span>
                  <span className="demo-job-title">{a.title}</span>
                  <span className="small muted">{a.company}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <section className="demo-posting" aria-label="The posting">
        <h3>The posting, as the extension reads it from LinkedIn</h3>
        <pre>{posting}</pre>
      </section>

      <aside className="demo-panel" aria-label="Side panel">
        <div className="topbar">
          <h1>Klartext Jobs</h1>
          <span className="small muted">side panel</span>
        </div>
        {noCard && (
          <p className="notice small" role="status">
            “{noCard}” was opened with auto-analysis off: in the extension it opens on LinkedIn, the demo has no card for it.
          </p>
        )}
        <Notices notices={notices} record={record} onApplied={onApplied} />
        <JobCard analysis={analysis} fit={fits.get(jobId)} now={new Date(DEMO_NOW)} />
        <Meta analysis={analysis} />
        <details className="small">
          <summary className="muted">Text sent for analysis ({posting.length.toLocaleString()} characters, contacts masked)</summary>
          <pre>{maskContacts(posting)}</pre>
        </details>
      </aside>
    </div>
  );
}

function Meta({ analysis }: { analysis: JobAnalysis }) {
  const { model, usage } = analysis.meta;
  return (
    <div className="footer muted">
      <span>
        {model} · {(usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0) + usage.outputTokens).toLocaleString()}{' '}
        tokens
      </span>
    </div>
  );
}

function Report({ history, profile }: { history: History; profile: Profile }) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('all');
  const days = PERIODS.find((p) => p.id === period)!.days;
  const report = marketReport(joinJobs(history, data.analyses), {
    profile,
    since: days === null ? null : DEMO_NOW - days * DAY,
    now: DEMO_NOW,
  });

  return (
    <div className="report-page demo-report">
      <div className="topbar">
        <h2>Market report</h2>
        <div className="periods" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.id} aria-pressed={p.id === period} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <p className="small muted">
        In the extension: the jobs you opened on LinkedIn, StepStone and XING and their analyses, all in your browser. No extra API calls: the
        numbers describe your own search, not the whole market.
      </p>
      <MarketReport report={report} />
    </div>
  );
}
