import type { ReactNode } from 'react';
import type { JobAnalysis, Quoted } from '@/core/analysis';
import { BLUE_CARD, checkBlueCard } from '@/core/bluecard';
import type { Fit } from '@/core/score';
import { FitScore } from './FitScore';
import { formatSalary, isEmpty, label } from './format';

// Pure presentation: takes a finished analysis, no extension APIs. The static
// demo page renders the same component from saved analyses.

/** `fit` is null when there is no profile yet; the card then has no score. */
/**
 * `now` decides which year's Blue Card thresholds apply; the demo page pins it.
 */
export function JobCard({ analysis, fit = null, now = new Date() }: { analysis: JobAnalysis; fit?: Fit | null; now?: Date }) {
  const a = analysis;
  const place = [a.company, a.location.value].filter(Boolean).join(' · ');

  return (
    <article className="card">
      <header>
        <h2>{a.title}</h2>
        {place && <p className="muted">{place}</p>}
      </header>

      {fit && <FitScore fit={fit} />}

      <German german={a.german} />

      <dl className="facts">
        <Fact name="Posted by" field={a.agency} text={AGENCY_TEXT[a.agency.value](a.agency.name)} tone={a.agency.value === 'recruitment_agency' ? 'warn' : undefined} extra={a.agency.source === 'known_list' ? 'On the list of known recruitment agencies.' : null} />
        <Fact name="Seniority" field={a.seniority} />
        <Fact name="Workplace" field={a.workplace} extra={a.workplace.detail} />
        <Fact name="Contract" field={a.contract} />
        <Fact name="Salary" field={a.salary} text={formatSalary(a.salary.value)} />
        <BlueCard salary={a.salary.value} now={now} />
        {/* "none" means the posting doesn't mention English: shown as not stated. */}
        <Fact name="English" field={a.english} text={a.english.value === 'none' ? null : undefined} />
        <Fact name="Visa" field={a.visaSponsorship} />
        <Fact name="Relocation" field={a.relocation} />
      </dl>

      <Stack stack={a.stack} fit={fit} />
      <Jargon jargon={a.jargon} />
    </article>
  );
}

const GERMAN_TONE = { required: 'bad', implicit: 'warn', nice_to_have: 'ok', none: 'good' } as const;
const GERMAN_TEXT = {
  required: 'German required',
  implicit: 'German implicitly needed',
  nice_to_have: 'German is a plus',
  none: 'No German needed',
};

function German({ german }: { german: JobAnalysis['german'] }) {
  const level = german.level ? ` (${german.level === 'native' ? 'native' : german.level})` : '';
  return (
    <section className={`german tone-${GERMAN_TONE[german.requirement]}`}>
      <strong>
        {GERMAN_TEXT[german.requirement]}
        {level}
      </strong>
      {german.rule && <p className="small">{german.rule}</p>}
      {german.evidence.map(({ quote, verified }) => (
        <Quote key={quote} quote={quote} verified={verified} />
      ))}
    </section>
  );
}

const AGENCY_TEXT = {
  recruitment_agency: (name: string | null) => (name ? `Recruitment agency (${name})` : 'Recruitment agency'),
  direct_employer: () => 'The employer',
  unspecified: () => null,
} satisfies Record<JobAnalysis['agency']['value'], (name: string | null) => string | null>;

// Only the problems are coloured.
const BLUE_CARD_TONE = { both: null, shortage: null, partly: 'warn', below: 'bad' } as const;

/** Salary against the EU Blue Card thresholds. Hidden when the posting states no comparable salary. */
function BlueCard({ salary, now }: { salary: JobAnalysis['salary']['value']; now: Date }) {
  const check = checkBlueCard(salary, now);
  if (!check) return null;
  const { year } = check.thresholds;
  return (
    <>
      <dt>Blue Card</dt>
      <dd>
        <details>
          <summary className={BLUE_CARD_TONE[check.status] ? `tone-text-${BLUE_CARD_TONE[check.status]}` : undefined}>{check.text}</summary>
          <p className="small">
            {year} thresholds{check.outdated && ` (the ${now.getFullYear()} ones are not in the extension yet)`}, from §{' '}
            <a href={BLUE_CARD.source} target="_blank" rel="noreferrer">
              18g AufenthG
            </a>
            . The lower one is for IT and other shortage jobs, and for graduates of the last three years. You also need a
            degree, or for IT jobs three years of experience. Not legal advice.
          </p>
        </details>
      </dd>
    </>
  );
}

type FactProps<T> = { name: string; field: Quoted<T>; text?: string | null; extra?: string | null; tone?: 'warn' };

function Fact<T>({ name, field, text, extra, tone }: FactProps<T>) {
  // `text` overrides the label for values that aren't a plain enum (salary);
  // null then means "not stated".
  const empty = text === undefined ? isEmpty(field.value) : text === null;
  const shown = text === undefined ? label(field.value as string | null) : (text ?? label(null));

  return (
    <>
      <dt>{name}</dt>
      <dd>
        {empty ? (
          <span className="muted">{shown}</span>
        ) : (
          <details>
            <summary className={tone ? `tone-text-${tone}` : undefined}>
              {shown}
              {!field.verified && <Unverified />}
            </summary>
            {extra && <p className="small">{extra}</p>}
            {field.quote ? <Quote quote={field.quote} verified={field.verified} /> : <p className="small muted">No quote given.</p>}
          </details>
        )}
      </dd>
    </>
  );
}

function Stack({ stack, fit }: { stack: JobAnalysis['stack']; fit: Fit | null }) {
  if (stack.length === 0) return null;
  // With a profile, chips show which skills the user has.
  const has = new Map([...(fit?.skills.matched ?? []), ...(fit?.skills.niceMatched ?? [])].map((m) => [m.job, m.profile]));
  const group = (requirement: 'required' | 'nice_to_have', title: string) => {
    const items = stack.filter((s) => s.requirement === requirement);
    if (items.length === 0) return null;
    return (
      <Section title={title}>
        <ul className="chips">
          {items.map((s) => {
            const covered = has.get(s.value);
            const classes = [s.verified ? '' : 'unverified', fit ? (covered ? 'have' : 'missing') : ''].filter(Boolean).join(' ');
            const hint = [s.quote ?? 'No quote given.', covered && covered !== s.value ? `You have: ${covered}` : ''].filter(Boolean).join('\n');
            return (
              <li key={s.value} className={classes} title={hint}>
                {fit && (covered ? '✓ ' : '✗ ')}
                {s.value}
              </li>
            );
          })}
        </ul>
      </Section>
    );
  };
  return (
    <>
      {group('required', 'Must have')}
      {group('nice_to_have', 'Nice to have')}
    </>
  );
}

function Jargon({ jargon }: { jargon: JobAnalysis['jargon'] }) {
  if (jargon.length === 0) return null;
  return (
    <Section title="German terms">
      <dl className="jargon">
        {jargon.map((j) => (
          <div key={j.term}>
            <dt>{j.match}</dt>
            <dd>{j.meaning}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Quote({ quote, verified }: { quote: string; verified: boolean }) {
  return (
    <blockquote className={verified ? '' : 'unverified'}>
      “{quote}”{!verified && <Unverified />}
    </blockquote>
  );
}

function Unverified() {
  return (
    <span className="badge" title="This quote was not found in the posting. Check the posting before trusting this value.">
      unverified
    </span>
  );
}
