import { useEffect, useState } from 'react';
import { browser } from '#imports';
import { MarketReport } from '@/components/MarketReport';
import type { Profile } from '@/core/profile';
import { marketReport, type ReportJob } from '@/core/report';
import { loadReportJobs, watchReportJobs } from '@/lib/report-data';
import { profileSetting } from '@/lib/settings';

const DAY = 24 * 60 * 60_000;
const PERIODS = [
  { id: 'all', label: 'All time', days: null },
  { id: '30', label: 'Last 30 days', days: 30 },
  { id: '7', label: 'Last 7 days', days: 7 },
] as const;

/** The market report as a full page: the side panel is too narrow for it. */
export default function App() {
  const [jobs, setJobs] = useState<ReportJob[] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('all');

  useEffect(() => {
    const load = () => void loadReportJobs().then(setJobs);
    load();
    void profileSetting.getValue().then(setProfile);
    const unwatchProfile = profileSetting.watch(setProfile);
    // New jobs opened in another tab show up without a reload.
    const unwatchJobs = watchReportJobs(load);
    return () => {
      unwatchProfile();
      unwatchJobs();
    };
  }, []);

  const days = PERIODS.find((p) => p.id === period)!.days;
  const now = Date.now();
  const report = jobs ? marketReport(jobs, { profile, since: days === null ? null : now - days * DAY, now }) : null;

  return (
    <main className="report-page">
      <div className="topbar">
        <h1>Market report</h1>
        <div className="periods" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.id} aria-pressed={p.id === period} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <p className="small muted">
        From the jobs you opened on LinkedIn, StepStone and XING and their analyses, all in this browser. No extra API calls: the numbers
        describe your own search, not the whole market.
      </p>
      {report ? <MarketReport report={report} /> : <p className="muted">Loading…</p>}
      <p className="small muted" style={{ marginTop: 24 }}>
        <button className="link" onClick={() => void browser.runtime.openOptionsPage()}>
          Settings and your data
        </button>
      </p>
    </main>
  );
}
