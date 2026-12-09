// Dev tool: draft a profile from a CV text file with the real API. Prints the
// profile, and the roles behind the computed years to stderr.
// Usage: ANTHROPIC_API_KEY=… npx tsx scripts/profile.ts <cv.txt>
import { readFileSync } from 'node:fs';
import { AnthropicProvider } from '../core/llm/anthropic';
import type { LlmProvider } from '../core/llm/provider';
import { profileFromCv } from '../core/profile';

const file = process.argv[2];
if (!file || !process.env.ANTHROPIC_API_KEY) {
  console.error('Usage: ANTHROPIC_API_KEY=… npx tsx scripts/profile.ts <cv.txt>');
  process.exit(1);
}
const real = new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY });
const provider: LlmProvider = {
  model: real.model,
  extract: async (prompt) => {
    const result = await real.extract(prompt);
    console.error((result.output as { roles: unknown }).roles);
    return result;
  },
};
const started = Date.now();
const { profile, usage } = await profileFromCv(readFileSync(file, 'utf8'), provider);
console.log(JSON.stringify(profile));
console.error(`${Date.now() - started} ms`, usage);
