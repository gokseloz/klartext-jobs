// Turns graded rows into a Markdown report. The private set gets numbers only:
// no misses, so nothing from a real posting ends up in the committed report.
import type { LlmUsage } from '../core/llm/provider';
import type { Grade } from './grade';
import type { LoadedCase } from './load';

export type Variant = { name: string; effort?: string; thinking?: string; fake?: boolean };
export type Row = { variant: string; rep: number; caseId: string; set: LoadedCase['set']; ms: number; usage: LlmUsage; grade: Grade };
type Attempt = { variant: string; rep: number; caseId: string; set: LoadedCase['set'] };

// Claude Haiku 5.5, prompts up to 100K tokens, USD per token. Cache reads are
// 0.1x the input rate, 5-minute cache writes 1.25x.
const PRICE = { input: 0.1e-6, output: 0.5e-6, cacheRead: 0.01e-6, cacheWrite: 0.125e-6 };

export const cost = (u: LlmUsage) =>
  u.inputTokens * PRICE.input + u.outputTokens * PRICE.output + (u.cacheReadTokens ?? 0) * PRICE.cacheRead + (u.cacheWriteTokens ?? 0) * PRICE.cacheWrite;

const pct = (n: number, d: number) => (d === 0 ? '–' : `${Math.round((100 * n) / d)}%`);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
};
const rate = (checks: { pass: boolean }[]) => ({ pass: checks.filter((c) => c.pass).length, total: checks.length });

function summaryRow(v: Variant, rows: Row[], errors: number) {
  const reps = [...new Set(rows.map((r) => r.rep))];
  const perRep = reps.map((rep) => {
    const r = rate(rows.filter((x) => x.rep === rep).flatMap((x) => x.grade.fields));
    return r.pass / r.total;
  });
  const fields = rate(rows.flatMap((r) => r.grade.fields));
  const stack = rate(rows.flatMap((r) => r.grade.stack));
  const absent = rate(rows.flatMap((r) => r.grade.absent));
  const quotes = rows.reduce((a, r) => ({ t: a.t + r.grade.quotes.total, v: a.v + r.grade.quotes.verified }), { t: 0, v: 0 });
  const range = perRep.length > 1 ? ` (${pct(Math.min(...perRep), 1)}–${pct(Math.max(...perRep), 1)})` : '';
  const settings = v.fake ? 'baseline' : `effort ${v.effort}, thinking ${v.thinking}`;
  const cells = [`**${v.name}**`, settings, pct(fields.pass, fields.total) + range, pct(stack.pass, stack.total), pct(absent.pass, absent.total), pct(quotes.v, quotes.t)];
  if (v.fake) return [...cells, '–', '–', '–', '–', '–', '–', String(errors)];
  const u: LlmUsage[] = rows.map((r) => r.usage);
  const cached = mean(u.map((x) => (x.cacheReadTokens ?? 0) / (x.inputTokens + (x.cacheReadTokens ?? 0) + (x.cacheWriteTokens ?? 0))));
  return [
    ...cells,
    Math.round(mean(u.map((x) => x.inputTokens + (x.cacheReadTokens ?? 0) + (x.cacheWriteTokens ?? 0)))).toLocaleString('en'),
    Math.round(mean(u.map((x) => x.outputTokens))).toLocaleString('en'),
    pct(cached, 1),
    `$${mean(u.map(cost)).toFixed(5)}`,
    (quantile(rows.map((r) => r.ms), 0.5) / 1000).toFixed(1),
    (quantile(rows.map((r) => r.ms), 0.9) / 1000).toFixed(1),
    String(errors),
  ];
}

const table = (head: string[], body: string[][]) =>
  [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');

const fmt = (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x));

export function renderReport(input: {
  meta: { date: string; model: string; promptVersion: number; reps: number; runDir: string };
  variants: Variant[];
  cases: LoadedCase[];
  rows: Row[];
  errors: Attempt[];
}): string {
  const { meta, variants, cases, rows, errors } = input;
  const sets = (['synthetic', 'private'] as const).filter((s) => cases.some((c) => c.set === s));
  const out: string[] = [
    '# Eval report',
    '',
    `${meta.date} · ${meta.model} · prompt v${meta.promptVersion} · ${meta.reps} reps per model variant · ` +
      sets.map((s) => `${cases.filter((c) => c.set === s).length} ${s} cases`).join(', '),
    '',
    'Fields: share of graded fields (company, seniority, workplace, location, contract, salary, German requirement and level, English, visa, relocation) that match the expected value, with the range over reps. ' +
      'Stack: expected skills found with the right requirement. No made-up skills: skills that must not appear did not. Quotes: quotes found in the posting. ' +
      'Input tokens include cached ones; cost is per analysis at Haiku 5.5 prices. Errors: attempts with no answer (not scored).',
  ];

  const head = ['Variant', 'Settings', 'Fields', 'Stack', 'No made-up skills', 'Quotes verified', 'Input tok', 'Output tok', 'Cached', '$/analysis', 'p50 s', 'p90 s', 'Errors'];
  for (const set of sets) {
    const body = variants.map((v) => {
      const vRows = rows.filter((r) => r.variant === v.name && r.set === set);
      const vErrors = errors.filter((e) => e.variant === v.name && e.set === set).length;
      return summaryRow(v, vRows, vErrors);
    });
    out.push('', `## Summary: ${set} set`, '', table(head, body));
  }

  // Per field, synthetic set only.
  const synth = rows.filter((r) => r.set === 'synthetic');
  const fieldNames = [...new Set(synth.flatMap((r) => r.grade.fields.map((f) => f.field)))];
  out.push(
    '',
    '## Per field (synthetic set, all reps)',
    '',
    table(
      ['Field', ...variants.map((v) => v.name)],
      fieldNames.map((f) => [
        f,
        ...variants.map((v) => {
          const r = rate(synth.filter((x) => x.variant === v.name).flatMap((x) => x.grade.fields.filter((c) => c.field === f)));
          return `${pct(r.pass, r.total)} (${r.total})`;
        }),
      ]),
    ),
  );

  // Misses, synthetic set only, grouped over reps.
  out.push('', '## Misses (synthetic set)', '');
  for (const v of variants.filter((x) => !x.fake)) {
    const misses = new Map<string, number>();
    for (const r of synth.filter((x) => x.variant === v.name)) {
      for (const c of [...r.grade.fields, ...r.grade.stack, ...r.grade.absent].filter((x) => !x.pass)) {
        const key = `\`${r.caseId}\` ${c.field}: want ${fmt(c.want)}, got ${fmt(c.got)}`;
        misses.set(key, (misses.get(key) ?? 0) + 1);
      }
    }
    const reps = new Set(synth.filter((x) => x.variant === v.name).map((x) => x.rep)).size;
    out.push(`**${v.name}**${misses.size ? '' : ': none'}`, '');
    for (const [key, n] of [...misses].sort()) out.push(`- ${key} (${n}/${reps})`);
    out.push('');
  }
  return out.join('\n');
}
