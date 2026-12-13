import { browser } from '#imports';

/**
 * Shows the market report: switches to the tab that already has it open, or
 * opens a new one. `runtime.getContexts` lists the extension's own open pages
 * with their tab, so this needs no "tabs" permission.
 */
export async function openReport() {
  const url = browser.runtime.getURL('/report.html');
  const [open] = await browser.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] });
  if (open && open.tabId >= 0) {
    await browser.tabs.update(open.tabId, { active: true });
    await browser.windows.update(open.windowId, { focused: true });
  } else {
    await browser.tabs.create({ url });
  }
}
