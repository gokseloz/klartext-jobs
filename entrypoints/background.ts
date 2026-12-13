import { browser, defineBackground } from '#imports';
import { AnthropicProvider, DEFAULT_MODEL, testApiKey } from '@/core/llm/anthropic';
import { LlmError } from '@/core/llm/provider';
import { profileFromCv } from '@/core/profile';
import type { Message, ProfileFromCvResult, TestKeyResult } from '@/core/types';
import { recordKey, recordNames, recordSeen, setApplied } from '@/core/history';
import { PROMPT_VERSION } from '@/core/prompt';
import { clearAnalysisState, pruneAnalysisCache } from '@/lib/analysis-store';
import { createAnalyzer } from '@/lib/analyzer';
import { clearCurrentJob, getCurrentJob, setCurrentJob } from '@/lib/current-job';
import { createHistoryWriter } from '@/lib/history-store';
import { apiKeySetting, autoAnalyzeSetting } from '@/lib/settings';

export default defineBackground(() => {
  // The toolbar icon opens the side panel instead of a popup.
  browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  // All API calls happen here: the key never reaches the content script or the
  // page, and the side panel only reads results from storage.
  const getProvider = async () => {
    const apiKey = await apiKeySetting.getValue();
    return apiKey ? new AnthropicProvider({ apiKey }) : null;
  };
  // The background is the only writer of the history.
  const writeHistory = createHistoryWriter();
  const analyzer = createAnalyzer({
    model: DEFAULT_MODEL,
    getProvider,
    // The job site's header usually names the job already; this covers when it can't be read.
    onAnalysis: async (a) => void (await writeHistory((h) => recordNames(h, recordKey(a), a))),
  });

  // Analyses from an older prompt version are never shown again: drop them on
  // install/update and on browser start. Not only on "update": an unpacked
  // extension loaded with --load-extension doesn't get that event.
  const prune = () => void pruneAnalysisCache(PROMPT_VERSION, DEFAULT_MODEL).catch(console.error);
  browser.runtime.onInstalled.addListener(prune);
  browser.runtime.onStartup.addListener(prune);

  browser.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
    switch (message?.type) {
      // The LinkedIn, StepStone and XING content scripts report each job the user opens.
      case 'job:seen': {
        const tabId = sender.tab?.id;
        if (tabId === undefined) return;
        void (async () => {
          const previous = await getCurrentJob(tabId);
          // History first: the panel reads it when the current job changes.
          await writeHistory((h) => recordSeen(h, message.job));
          await setCurrentJob(tabId, message.job);
          if (previous?.jobId !== message.job.jobId) await clearAnalysisState(tabId);
          if (await autoAnalyzeSetting.getValue()) await analyzer.run(tabId, message.job);
        })();
        return;
      }

      // The side panel's Analyze / Retry button.
      case 'analysis:run': {
        void getCurrentJob(message.tabId).then(
          (job) => job && analyzer.run(message.tabId, job, { force: message.force }),
        );
        return;
      }

      // The side panel's "Mark as applied" button.
      case 'history:applied': {
        const key = recordKey(message);
        void writeHistory((h) => setApplied(h, key, message.applied ? Date.now() : null));
        return;
      }

      // The settings page's "Delete my data" button. Key, profile and settings stay.
      case 'data:clear': {
        void Promise.all([writeHistory(() => ({})), pruneAnalysisCache(PROMPT_VERSION, DEFAULT_MODEL, { all: true })]).then(() =>
          sendResponse({ ok: true }),
        );
        return true;
      }

      case 'key:test': {
        testApiKey(message.apiKey)
          .then(() => sendResponse({ ok: true } satisfies TestKeyResult))
          .catch((error: LlmError) => sendResponse({ ok: false, message: error.message } satisfies TestKeyResult));
        return true; // keeps the channel open for the async answer
      }

      // The settings page's "Read my CV" button. The draft goes back to the
      // form; it is saved only when the user saves the form.
      case 'profile:fromCv': {
        void (async (): Promise<ProfileFromCvResult> => {
          const provider = await getProvider();
          if (!provider) return { ok: false, message: 'Add your Anthropic API key first.' };
          try {
            const { profile } = await profileFromCv(message.cv, provider, message.keep);
            return { ok: true, profile };
          } catch (error) {
            return { ok: false, message: error instanceof Error ? error.message : String(error) };
          }
        })().then(sendResponse);
        return true;
      }
    }
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void clearCurrentJob(tabId);
    void clearAnalysisState(tabId);
  });
});
