// Dev tool: draft a profile from a CV with the real API. Prints the profile,
// and the roles behind the computed years to stderr. A PDF is read with the
// same code as the settings page (pdf.js, core/pdf.ts); --text prints that
// text and stops, without an API call.
// Usage: ANTHROPIC_API_KEY=… npx tsx scripts/profile.ts <cv.txt | cv.pdf> [--text]
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { AnthropicProvider } from '../core/llm/anthropic';
import type { LlmProvider } from '../core/llm/provider';
import { pdfText } from '../core/pdf';
import { profileFromCv } from '../core/profile';

const file = process.argv[2];
const textOnly = process.argv.includes('--text');
if (!file || (!textOnly && !process.env.ANTHROPIC_API_KEY)) {
  console.error('Usage: ANTHROPIC_API_KEY=… npx tsx scripts/profile.ts <cv.txt | cv.pdf> [--text]');
  process.exit(1);
}

async function readCv(path: string): Promise<string> {
  if (!path.toLowerCase().endsWith('.pdf')) return readFileSync(path, 'utf8');
  const task = getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0 });
  try {
    const { text, pages, pagesRead } = await pdfText(await task.promise);
    console.error(`PDF: ${pagesRead} of ${pages} pages, ${text.length} characters`);
    return text;
  } finally {
    await task.destroy();
  }
}

const cv = await readCv(file);
if (textOnly) {
  console.log(cv);
  process.exit(0);
}

const real = new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY! });
const provider: LlmProvider = {
  model: real.model,
  extract: async (prompt) => {
    const result = await real.extract(prompt);
    console.error((result.output as { roles: unknown }).roles);
    return result;
  },
};
const started = Date.now();
const { profile, usage } = await profileFromCv(cv, provider);
console.log(JSON.stringify(profile));
console.error(`${Date.now() - started} ms`, usage);
