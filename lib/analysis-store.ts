import { browser, storage } from '#imports';
import type { JobAnalysis } from '@/core/analysis';
import type { LlmErrorCode } from '@/core/llm/provider';
import type { SeenJob } from '@/core/types';

// Finished analyses, kept across browser restarts. The key includes the prompt
// version and the model, so changing either never shows a stale result.
const cacheKey = (job: Pick<SeenJob, 'site' | 'jobId'>, promptVersion: number, model: string) =>
  `local:analysis:${job.site}:${job.jobId}:${promptVersion}:${model}` as const;

export const getCachedAnalysis = (job: Pick<SeenJob, 'site' | 'jobId'>, promptVersion: number, model: string) =>
  storage.getItem<JobAnalysis>(cacheKey(job, promptVersion, model));

export const cacheAnalysis = (analysis: JobAnalysis) =>
  storage.setItem(cacheKey(analysis, analysis.meta.promptVersion, analysis.meta.model), analysis);

export const ANALYSIS_PREFIX = 'analysis:';

/**
 * Removes cached analyses from older prompt versions or other models: they are
 * never shown again (the key no longer matches). Run after an update.
 * Returns the number of analyses left.
 */
export async function pruneAnalysisCache(promptVersion: number, model: string, { all = false } = {}) {
  const items = await browser.storage.local.get(null);
  const keys = Object.keys(items).filter((k) => k.startsWith(ANALYSIS_PREFIX));
  const current = (k: string) => !all && k.endsWith(`:${promptVersion}:${model}`);
  const stale = keys.filter((k) => !current(k));
  if (stale.length > 0) await browser.storage.local.remove(stale);
  return keys.length - stale.length;
}

/** Number of cached analyses, for the settings page. */
export async function countCachedAnalyses() {
  const items = await browser.storage.local.get(null);
  return Object.keys(items).filter((k) => k.startsWith(ANALYSIS_PREFIX)).length;
}

/** What the side panel shows for the job in a tab. */
export type AnalysisState =
  | { jobId: string; status: 'loading' }
  | { jobId: string; status: 'done'; analysis: JobAnalysis }
  | { jobId: string; status: 'error'; code: LlmErrorCode; message: string };

// Per tab, in session storage like the current job (see current-job.ts).
const stateKey = (tabId: number) => `session:analysisState:${tabId}` as const;

export const getAnalysisState = (tabId: number) => storage.getItem<AnalysisState>(stateKey(tabId));

export const setAnalysisState = (tabId: number, state: AnalysisState) => storage.setItem(stateKey(tabId), state);

export const clearAnalysisState = (tabId: number) => storage.removeItem(stateKey(tabId));

export const watchAnalysisState = (tabId: number, onChange: (state: AnalysisState | null) => void) =>
  storage.watch<AnalysisState>(stateKey(tabId), onChange);
