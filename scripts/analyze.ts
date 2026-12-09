// Dev tool: analyse a posting from a text file with the real API.
// Usage: ANTHROPIC_API_KEY=… npx tsx scripts/analyze.ts <file.txt>
import { readFileSync } from 'node:fs';
import { analyzeJob } from '../core/analysis';
import { AnthropicProvider } from '../core/llm/anthropic';

const file = process.argv[2];
if (!file || !process.env.ANTHROPIC_API_KEY) {
  console.error('Usage: ANTHROPIC_API_KEY=… npx tsx scripts/analyze.ts <file.txt>');
  process.exit(1);
}
const text = readFileSync(file, 'utf8');
const provider = new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY });
const started = Date.now();
const analysis = await analyzeJob({ site: 'linkedin', jobId: 'local', url: file, text, seenAt: started }, provider);
console.log(JSON.stringify(analysis, null, 2));
console.error(`${Date.now() - started} ms`);
