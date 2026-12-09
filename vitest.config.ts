import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// WxtVitest sets up the `@/` alias, `#imports` and an in-memory fake `browser`.
export default defineConfig({
  plugins: [WxtVitest()],
});
