import { analyzeJob, type JobAnalysis } from '@/core/analysis';
import { LlmError, type LlmProvider } from '@/core/llm/provider';
import { PROMPT_VERSION } from '@/core/prompt';
import type { SeenJob } from '@/core/types';
import { cacheAnalysis, getCachedAnalysis, setAnalysisState } from './analysis-store';
import { getCurrentJob } from './current-job';

type Deps = {
  /** null when there is no API key yet. */
  getProvider: () => Promise<LlmProvider | null>;
  /** The model the next analysis would use; part of the cache key. */
  model: string;
  /** Called with every new analysis (not cached ones), e.g. to name the job in the history. */
  onAnalysis?: (analysis: JobAnalysis) => Promise<void>;
};

/**
 * Runs analyses for tabs in the background script: cache first, at most one
 * API call per job at a time, and results only land in the tab if it still
 * shows that job.
 */
export function createAnalyzer({ getProvider, model, onAnalysis }: Deps) {
  const inFlight = new Map<string, Promise<JobAnalysis>>();

  async function run(tabId: number, job: SeenJob, { force = false } = {}) {
    try {
      await analyze(tabId, job, force);
    } catch (error) {
      // Anything unexpected (storage, SDK setup) must still reach the panel,
      // or it would wait for a result forever.
      if (!(await stillShows(tabId, job))) return;
      const { code, message } = error instanceof LlmError ? error : new LlmError('unknown', String(error));
      await setAnalysisState(tabId, { jobId: job.jobId, status: 'error', code, message });
    }
  }

  async function analyze(tabId: number, job: SeenJob, force: boolean) {
    if (!force) {
      const cached = await getCachedAnalysis(job, PROMPT_VERSION, model);
      if (cached) return setAnalysisState(tabId, { jobId: job.jobId, status: 'done', analysis: cached });
    }

    const provider = await getProvider();
    if (!provider) throw new LlmError('no_key', 'Add your Anthropic API key in the settings.');

    await setAnalysisState(tabId, { jobId: job.jobId, status: 'loading' });

    // LinkedIn re-renders the pane (e.g. "Posted 1 hour ago" ticking), so the
    // same job can be reported again while its first analysis is still running.
    const flightKey = `${job.site}:${job.jobId}`;
    let flight = inFlight.get(flightKey);
    if (!flight) {
      flight = analyzeJob(job, provider)
        .then(async (analysis) => {
          await cacheAnalysis(analysis);
          await onAnalysis?.(analysis);
          return analysis;
        })
        .finally(() => inFlight.delete(flightKey));
      inFlight.set(flightKey, flight);
    }

    const analysis = await flight;
    if (await stillShows(tabId, job)) await setAnalysisState(tabId, { jobId: job.jobId, status: 'done', analysis });
  }

  return { run };
}

/** The user may have opened another job while the API call was running. */
async function stillShows(tabId: number, job: SeenJob) {
  return (await getCurrentJob(tabId))?.jobId === job.jobId;
}
