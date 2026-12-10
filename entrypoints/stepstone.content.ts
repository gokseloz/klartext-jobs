import { browser, defineContentScript } from '#imports';
import { stepstoneJobId, stepstoneJobUrl, stepstoneText } from '@/core/stepstone';
import type { JobSeenMessage } from '@/core/types';
import { readStepStonePage } from '@/lib/stepstone-dom';

export default defineContentScript({
  // Job pages only: StepStone loads each job as its own page.
  matches: ['https://www.stepstone.de/stellenangebote--*'],

  main(ctx) {
    const jobId = stepstoneJobId(location.href);
    if (!jobId) return;
    const url = stepstoneJobUrl(location.href);
    let lastSent = '';

    // Poll until the page has rendered, and again when the tab comes back into
    // view, so the panel follows the tab the user looks at. Only reads the page.
    ctx.setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      const page = readStepStonePage(document);
      if (!page) return;
      const text = stepstoneText(page, Date.now());

      if (text === lastSent) return;
      lastSent = text;

      const message: JobSeenMessage = {
        type: 'job:seen',
        job: { site: 'stepstone', jobId, url, text, seenAt: Date.now() },
      };
      // Fails only if the extension was reloaded and this script is orphaned.
      browser.runtime.sendMessage(message).catch(() => {});
    }, 1000);
  },
});
