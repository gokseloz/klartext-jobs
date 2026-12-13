import { browser, defineContentScript } from '#imports';
import type { JobSeenMessage } from '@/core/types';
import { xingJobId, xingJobUrl, xingText } from '@/core/xing';
import { readXingPage } from '@/lib/xing-dom';

export default defineContentScript({
  // All of /jobs/: the search opens jobs in a new tab, but "Similar jobs" on a
  // job page may change the URL without a reload, so the ID is read every tick.
  matches: ['https://www.xing.com/jobs/*'],

  main(ctx) {
    let lastSent = '';

    // Poll until the page has rendered, and again when the tab comes back into
    // view, so the panel follows the tab the user looks at. Only reads the page.
    ctx.setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      const jobId = xingJobId(location.href);
      if (!jobId) return;

      const page = readXingPage(document);
      if (!page) return;
      const text = xingText(page, Date.now());

      const key = `${jobId}\n${text}`;
      if (key === lastSent) return;
      lastSent = key;

      const message: JobSeenMessage = {
        type: 'job:seen',
        job: { site: 'xing', jobId, url: xingJobUrl(location.href), text, seenAt: Date.now() },
      };
      // Fails only if the extension was reloaded and this script is orphaned.
      browser.runtime.sendMessage(message).catch(() => {});
    }, 1000);
  },
});
