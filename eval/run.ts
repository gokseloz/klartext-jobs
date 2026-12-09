// Eval runner: analyses every case with each variant, grades the result and
// writes a report.
//
//   ANTHROPIC_API_KEY=… npx tsx eval/run.ts [--variants low,off,medium] [--reps 3]
//     [--cases id1,id2] [--private] [--concurrency 3] [--report]
//
// The variants `oracle` and `null` need no key and cost nothing; run them
// first after changing cases or the grader.
//
// Every attempt goes through `analyzeJob`, the same function the extension
// calls. Per (case, rep) the full analysis is written to
// eval/runs/<time>/results.jsonl; attempts that produced no analysis go to
// errors.jsonl and are not scored as wrong answers.
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { analyzeJob, type JobAnalysis } from '../core/analysis';
import { AnthropicProvider, DEFAULT_MODEL, type Effort, type Thinking } from '../core/llm/anthropic';
import { LlmError, type LlmProvider } from '../core/llm/provider';
import { PROMPT_VERSION } from '../core/prompt';
import { fakeProvider, nullExtraction, oracleExtraction } from './baselines';
import { grade, type Grade } from './grade';
import { loadCases, type LoadedCase } from './load';
import { renderReport, type Row, type Variant } from './report';

const VARIANTS: Record<string, Omit<Variant, 'name'>> = {
  low: { effort: 'low', thinking: 'adaptive' },
  off: { effort: 'low', thinking: 'disabled' },
  medium: { effort: 'medium', thinking: 'adaptive' },
  oracle: { fake: true },
  null: { fake: true },
};
// One case may not take longer than this, retries included.
const CASE_TIMEOUT_MS = 90_000;

const { values: args } = parseArgs({
  options: {
    variants: { type: 'string', default: 'low,off,medium' },
    reps: { type: 'string', default: '3' },
    cases: { type: 'string' },
    private: { type: 'boolean', default: false },
    concurrency: { type: 'string', default: '3' },
    report: { type: 'boolean', default: false },
  },
});

const variants: Variant[] = args.variants.split(',').map((name) => {
  if (!VARIANTS[name]) throw new Error(`Unknown variant "${name}". Known: ${Object.keys(VARIANTS).join(', ')}`);
  return { name, ...VARIANTS[name] };
});
const reps = Number(args.reps);
let cases = loadCases({ includePrivate: args.private });
if (args.cases) {
  const ids = new Set(args.cases.split(','));
  cases = cases.filter((c) => ids.has(c.id));
}
const apiKey = process.env.ANTHROPIC_API_KEY;
if (variants.some((v) => !v.fake) && !apiKey) {
  console.error('ANTHROPIC_API_KEY is not set. Only the oracle and null variants run without it.');
  process.exit(1);
}

function providerFor(v: Variant, c: LoadedCase): LlmProvider {
  if (v.name === 'oracle') return fakeProvider('oracle', () => oracleExtraction(c));
  if (v.name === 'null') return fakeProvider('null', nullExtraction);
  return new AnthropicProvider({ apiKey: apiKey!, effort: v.effort as Effort, thinking: v.thinking as Thinking });
}

const runDir = join(import.meta.dirname, 'runs', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(runDir, { recursive: true });
const log = (file: string, row: unknown) => appendFileSync(join(runDir, file), JSON.stringify(row) + '\n');

type Attempt = { variant: string; rep: number; caseId: string; set: LoadedCase['set'] };

async function runOne(v: Variant, c: LoadedCase, rep: number): Promise<Row | null> {
  const attempt: Attempt = { variant: v.name, rep, caseId: c.id, set: c.set };
  const provider = providerFor(v, c);
  let servedModel: string | undefined;
  // Wrap extract to see which model answered.
  const watched: LlmProvider = {
    model: provider.model,
    extract: async (p) => {
      const result = await provider.extract(p);
      servedModel = result.servedModel;
      return result;
    },
  };
  const started = performance.now();
  try {
    const job = { site: 'linkedin' as const, jobId: c.id, url: `eval:${c.id}`, text: c.text, seenAt: 0 };
    const analysis: JobAnalysis = await withTimeout(analyzeJob(job, watched, 0), CASE_TIMEOUT_MS);
    const ms = Math.round(performance.now() - started);
    if (!v.fake && servedModel !== DEFAULT_MODEL) {
      throw new LlmError('unknown', `Asked for ${DEFAULT_MODEL}, served by ${servedModel}`);
    }
    const g: Grade = grade(analysis, c.expect);
    const row: Row = { ...attempt, ms, usage: analysis.meta.usage, grade: g };
    log('results.jsonl', { ...row, servedModel, analysis });
    return row;
  } catch (error) {
    const code = error instanceof LlmError ? error.code : 'harness';
    log('errors.jsonl', { ...attempt, code, message: String(error) });
    console.error(`  ✗ ${v.name} rep ${rep} ${c.id}: ${code} ${String(error)}`);
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new LlmError('unknown', `timeout after ${ms} ms`)), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Runs `tasks` with at most `limit` at a time, keeping the input order. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

const rows: Row[] = [];
const errors: Attempt[] = [];
for (const v of variants) {
  const vReps = v.fake ? 1 : reps;
  for (let rep = 1; rep <= vReps; rep++) {
    console.error(`${v.name} rep ${rep}/${vReps}: ${cases.length} cases`);
    const results = await pool(
      cases.map((c) => () => runOne(v, c, rep)),
      v.fake ? 16 : Number(args.concurrency),
    );
    results.forEach((r, i) => (r ? rows.push(r) : errors.push({ variant: v.name, rep, caseId: cases[i]!.id, set: cases[i]!.set })));
  }
}

const meta = { date: new Date().toISOString().slice(0, 10), model: DEFAULT_MODEL, promptVersion: PROMPT_VERSION, reps, runDir };
const report = renderReport({ meta, variants, cases, rows, errors });
writeFileSync(join(runDir, 'REPORT.md'), report);
console.log(report);
if (args.report) {
  writeFileSync(join(import.meta.dirname, 'REPORT.md'), report);
  console.error('Wrote eval/REPORT.md');
}

