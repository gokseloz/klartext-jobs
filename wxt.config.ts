import { defineConfig } from 'wxt';
import pkg from './package.json' with { type: 'json' };

// Chrome keeps running the cached service worker of an unpacked extension when
// it is loaded again with the same version, so test builds get a fourth version
// part that changes every minute (see `npm run build:test`).
const version = process.env.KLARTEXT_STAMP
  ? `${pkg.version}.${Math.floor(Date.now() / 60_000) % 65_536}`
  : pkg.version;

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Klartext Jobs',
    version,
    description: 'German job ads, decoded. Explains the LinkedIn, StepStone or XING job you open, for internationals job hunting in Germany.',
    // 116: runtime.getContexts, which finds an open report tab (lib/open-report.ts).
    minimum_chrome_version: '116',
    permissions: ['sidePanel', 'storage'],
    // The background calls Anthropic's API with the user's own key.
    host_permissions: ['https://api.anthropic.com/*'],
    // A toolbar icon without a popup: clicking it opens the side panel (see background.ts).
    action: { default_title: 'Open Klartext Jobs' },
  },
});
