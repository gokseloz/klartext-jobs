import { useEffect, useState } from 'react';
import { browser } from '#imports';
import { JobCard } from '@/components/JobCard';
import { Notices } from '@/components/Notices';
import { type History, historyNotices, recordKey } from '@/core/history';
import { maskContacts } from '@/core/mask';
import type { AnalyzeMessage, AppliedMessage, SeenJob } from '@/core/types';
import { type AnalysisState, getAnalysisState, watchAnalysisState } from '@/lib/analysis-store';
import { getCurrentJob, watchCurrentJob } from '@/lib/current-job';
import { historyItem } from '@/lib/history-store';
import { openReport } from '@/lib/open-report';
import type { Profile } from '@/core/profile';
import { scoreFit } from '@/core/score';
import { autoAnalyzeSetting, profileSetting } from '@/lib/settings';

/** ID of the active tab in the window this side panel belongs to. */
function useActiveTabId() {
  // `sidepanel.html?tabId=…` pins a tab: lets the panel open as a normal page
  // for screenshots and e2e tests.
  const pinned = Number(new URLSearchParams(location.search).get('tabId')) || undefined;
  const [tabId, setTabId] = useState<number | undefined>(pinned);

  useEffect(() => {
    if (pinned) return;
    let windowId: number | undefined;
    const onActivated = (info: { tabId: number; windowId: number }) => {
      if (info.windowId === windowId) setTabId(info.tabId);
    };

    void browser.windows.getCurrent().then(async (win) => {
      windowId = win.id;
      const [tab] = await browser.tabs.query({ active: true, windowId });
      setTabId(tab?.id);
    });
    browser.tabs.onActivated.addListener(onActivated);
    return () => browser.tabs.onActivated.removeListener(onActivated);
  }, []);

  return tabId;
}

/** A per-tab storage value, loaded once and kept up to date. */
function useTabValue<T>(
  tabId: number | undefined,
  get: (tabId: number) => Promise<T | null>,
  watch: (tabId: number, onChange: (value: T | null) => void) => () => void,
) {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    setValue(null);
    if (tabId === undefined) return;

    let stale = false;
    void get(tabId).then((saved) => !stale && setValue(saved));
    const unwatch = watch(tabId, setValue);
    return () => {
      stale = true;
      unwatch();
    };
  }, [tabId]);

  return value;
}

function useAutoAnalyze() {
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    void autoAnalyzeSetting.getValue().then(setAuto);
    return autoAnalyzeSetting.watch(setAuto);
  }, []);
  return auto;
}

/** The saved profile, kept up to date: saving it in the settings re-scores the open job. */
function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    void profileSetting.getValue().then(setProfile);
    return profileSetting.watch(setProfile);
  }, []);
  return profile;
}

/** The job history, kept up to date: the background writes it. */
function useHistory() {
  const [history, setHistory] = useState<History>({});
  useEffect(() => {
    void historyItem.getValue().then(setHistory);
    return historyItem.watch(setHistory);
  }, []);
  return history;
}

const openSettings = () => void browser.runtime.openOptionsPage();

export default function App() {
  const tabId = useActiveTabId();
  const job = useTabValue<SeenJob>(tabId, getCurrentJob, watchCurrentJob);
  const state = useTabValue<AnalysisState>(tabId, getAnalysisState, watchAnalysisState);
  const auto = useAutoAnalyze();
  const profile = useProfile();
  const history = useHistory();

  const analyze = (force = false) => {
    if (tabId === undefined) return;
    void browser.runtime.sendMessage({ type: 'analysis:run', tabId, force } satisfies AnalyzeMessage);
  };

  return (
    <main>
      <div className="topbar">
        <h1>Klartext Jobs</h1>
        <div className="topbar-links">
          <button className="link" onClick={openReport}>
            Report{Object.keys(history).length > 0 ? ` (${Object.keys(history).length})` : ''}
          </button>
          <button className="link" onClick={openSettings}>
            Settings
          </button>
        </div>
      </div>

      {!job ? (
        <p className="muted">Open a job on LinkedIn to see it here.</p>
      ) : (
        <>
          <HistoryNotices job={job} history={history} />
          <JobView job={job} state={state?.jobId === job.jobId ? state : null} auto={auto} profile={profile} analyze={analyze} />
        </>
      )}
    </main>
  );
}

/** "Seen before" notices and the applied button. Shown before the analysis is ready, and without one. */
function HistoryNotices({ job, history }: { job: SeenJob; history: History }) {
  const record = history[recordKey(job)] ?? null;
  const notices = record ? historyNotices(record, history) : [];
  const onApplied = (applied: boolean) =>
    void browser.runtime.sendMessage({ type: 'history:applied', site: job.site, jobId: job.jobId, applied } satisfies AppliedMessage);
  return <Notices notices={notices} record={record} onApplied={record ? onApplied : undefined} />;
}

type JobViewProps = {
  job: SeenJob;
  state: AnalysisState | null;
  auto: boolean;
  profile: Profile | null;
  analyze: (force?: boolean) => void;
};

function JobView({ job, state, auto, profile, analyze }: JobViewProps) {
  if (state?.status === 'done') {
    const { meta } = state.analysis;
    // Not cached: cheap, and always matches the current profile.
    const fit = profile ? scoreFit(state.analysis, profile) : null;
    return (
      <>
        {!profile && (
          <p className="hint small">
            <button className="link" onClick={openSettings}>
              Add your profile
            </button>{' '}
            to see how well each job fits you.
          </p>
        )}
        <JobCard analysis={state.analysis} fit={fit} />
        <div className="footer muted">
          <span>
            {meta.model} · {(meta.usage.inputTokens + meta.usage.outputTokens).toLocaleString()} tokens ·{' '}
            {new Date(meta.analyzedAt).toLocaleString()}
          </span>
          <button className="link" onClick={() => analyze(true)}>
            Analyse again
          </button>
        </div>
        <SentText job={job} />
      </>
    );
  }

  if (state?.status === 'error') {
    const keyProblem = state.code === 'no_key' || state.code === 'invalid_key';
    return (
      <div className="notice">
        <p>{state.message}</p>
        <div className="actions">
          {keyProblem ? (
            <button className="primary" onClick={openSettings}>
              Open settings
            </button>
          ) : (
            <button onClick={() => analyze()}>Try again</button>
          )}
        </div>
      </div>
    );
  }

  // Loading, or about to load: with auto-analyse on, the background has
  // already been told about this job.
  if (state?.status === 'loading' || auto) return <Skeleton />;

  return (
    <div className="notice">
      <p>{titleOf(job)}</p>
      <div className="actions">
        <button className="primary" onClick={() => analyze()}>
          Analyse this job
        </button>
      </div>
    </div>
  );
}

/** Shows exactly what leaves the browser, for transparency. */
function SentText({ job }: { job: SeenJob }) {
  return (
    <details className="small">
      <summary className="muted">Text sent for analysis ({job.text.length.toLocaleString()} characters, contacts masked)</summary>
      <pre>{maskContacts(job.text)}</pre>
    </details>
  );
}

function Skeleton() {
  return (
    <div className="skeleton" aria-label="Analysing">
      <div style={{ width: '70%', height: 18 }} />
      <div style={{ width: '40%' }} />
      <div style={{ height: 44 }} />
      {[60, 50, 65, 45, 55].map((w) => (
        <div key={w} style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

// LinkedIn's first line is the company, the title comes in the document title;
// here the first non-empty line is good enough as a label.
const titleOf = (job: SeenJob) => job.text.split('\n').find((line) => line.trim()) ?? `Job ${job.jobId}`;
