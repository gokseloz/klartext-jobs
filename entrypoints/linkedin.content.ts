import { browser, defineContentScript } from '#imports';
import { jobIdFromUrl, jobUrl, stripLinkedInWidgets } from '@/core/linkedin';
import type { JobSeenMessage } from '@/core/types';
import { readJobText } from '@/lib/linkedin-dom';

export default defineContentScript({
  // All of LinkedIn, not only /jobs/*: LinkedIn is a single-page app, so the script
  // must already be running when the user goes from the feed to a job.
  matches: ['https://www.linkedin.com/*'],

  main(ctx) {
    let lastSent = '';

    // Poll once a second instead of hooking LinkedIn's router: cheap, and it keeps
    // working when their code changes. Only reads the page; never clicks or scrolls.
    ctx.setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      const jobId = jobIdFromUrl(location.href);
      if (!jobId) return;

      const pane = readJobText(document, jobId);
      if (!pane) return;
      const text = stripLinkedInWidgets(pane);

      const key = `${jobId}\n${text}`;
      if (key === lastSent) return;
      lastSent = key;

      const message: JobSeenMessage = {
        type: 'job:seen',
        job: { site: 'linkedin', jobId, url: jobUrl(jobId), text, seenAt: Date.now() },
      };
      // Fails only if the extension was reloaded and this script is orphaned.
      browser.runtime.sendMessage(message).catch(() => {});
    }, 1000);
  },
});
