import { browser } from '#imports';
import type { JobAnalysis } from '@/core/analysis';
import type { History } from '@/core/history';
import { joinJobs, type ReportJob } from '@/core/report';
import { ANALYSIS_PREFIX } from './analysis-store';
import { historyItem } from './history-store';

/** The history and every cached analysis, joined: the input of the market report. */
export async function loadReportJobs(): Promise<ReportJob[]> {
  const items = await browser.storage.local.get(null);
  const analyses = Object.entries(items)
    .filter(([key]) => key.startsWith(ANALYSIS_PREFIX))
    .map(([, value]) => value as JobAnalysis);
  const history = (await historyItem.getValue()) as History;
  return joinJobs(history, analyses);
}

/** Calls `onChange` when the history or an analysis changes. */
export function watchReportJobs(onChange: () => void) {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area !== 'local') return;
    if (Object.keys(changes).some((k) => k === 'history' || k.startsWith(ANALYSIS_PREFIX))) onChange();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
