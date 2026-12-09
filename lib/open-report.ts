import { browser } from '#imports';

/**
 * Opens the market report in a new tab. Finding an open one would need the
 * "tabs" permission (to match tab URLs), not worth it for this.
 */
export const openReport = () => void browser.tabs.create({ url: browser.runtime.getURL('/report.html') });
