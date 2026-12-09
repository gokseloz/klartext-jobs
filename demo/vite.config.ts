import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The static demo page (GitHub Pages): `npm run demo` / `npm run demo:build`.
// Same `@/` alias as the extension, so it imports the same components.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // Relative asset paths: works under /klartext-jobs/ on GitHub Pages and locally.
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('..', import.meta.url)) } },
  build: { outDir: 'dist', emptyOutDir: true },
});
