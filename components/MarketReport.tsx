import type { ReactNode } from 'react';
import { type MarketReport as Report, MIN_FOR_MEDIAN, type ReportRow, SMALL_SAMPLE } from '@/core/report';
import { label } from './format';

// Pure presentation, like JobCard: the static demo page renders the same
// report from saved jobs.
//
// Bars are meter lists: one row per value, one hue, the count at the end and
// the share in the row's tooltip and accessible name. Counts, not percentages,
// at the end: the sample is small, and "3" says more than "50%" of 6.

const eur = (n: number) => `€${Math.round(n / 1000)}k`;
const pct = (count: number, of: number) => (of === 0 ? 0 : Math.round((count / of) * 100));
const jobsText = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`;

export function MarketReport({ report: r }: { report: Report }) {
  if (r.opened === 0) {
    return <p className="muted">No jobs yet{r.since !== null ? ' in this period' : ''}. Open jobs on LinkedIn, StepStone or XING and they show up here.</p>;
  }
  const n = r.analysed;
  const germanNeeded = r.german.required + r.german.implicit;
  const agency = r.hiring.recruitment_agency;

  return (
    <article className="report">
      <div className="tiles">
        <Tile label="Jobs analysed" value={String(n)} sub={openedText(r)} />
        {n > 0 && <Tile label="Need German" value={`${pct(germanNeeded, n)}%`} sub={`${germanNeeded} of ${n}, required or implied`} />}
        {n > 0 && (
          <Tile
            label="Median salary"
            value={r.salary.median !== null ? eur(r.salary.median) : '–'}
            sub={r.salary.stated === 0 ? 'No job states one' : `${r.salary.stated} of ${n} state one`}
          />
        )}
        {n > 0 && <Tile label="Via agencies" value={`${pct(agency, n)}%`} sub={`${agency} of ${n}`} />}
        {r.fit && <Tile label="Median fit" value={String(Math.round(r.fit.median))} sub="Your profile, 0–100" />}
      </div>

      {n === 0 ? (
        <p className="muted">None of these jobs is analysed yet. Analyse a job in the side panel and it counts here.</p>
      ) : (
        <>
          {n < SMALL_SAMPLE && (
            <p className="hint small">
              Based on {jobsText(n)}: each new job still moves these numbers a lot.
            </p>
          )}

          <Section title="German" of={n}>
            <Meters
              of={n}
              rows={[
                { name: 'Required', count: r.german.required, extra: levelsText(r.german.levels) },
                { name: 'Implied', count: r.german.implicit, extra: 'Posting in German, or German-speaking clients' },
                { name: 'A plus', count: r.german.nice_to_have },
                { name: 'Not needed', count: r.german.none },
              ]}
            />
          </Section>

          <Section title="Workplace" of={n}>
            <Meters
              of={n}
              rows={(['remote', 'hybrid', 'onsite', 'unspecified'] as const).map((k) => ({ name: label(k), count: r.workplace[k] }))}
            />
          </Section>

          <Section title="Seniority" of={n}>
            <Meters
              of={n}
              rows={(['intern', 'junior', 'mid', 'senior', 'lead', 'principal', 'unspecified'] as const)
                .filter((k) => r.seniority[k] > 0)
                .map((k) => ({ name: label(k), count: r.seniority[k] }))}
            />
          </Section>

          <Section title="Salary" of={n}>
            <Salary report={r} />
          </Section>

          {r.skills.length > 0 && (
            <Section title="Most asked-for skills" of={n}>
              <Meters of={n} rows={r.skills.map((s) => ({ name: s.name, count: s.count, extra: s.required > 0 ? `A must-have in ${s.required}` : 'Only as a plus' }))} />
            </Section>
          )}

          {r.missing && (
            <Section title="Must-haves you don't list" of={n}>
              {r.missing.length === 0 ? (
                <p className="small">Your profile covers every must-have skill in these jobs.</p>
              ) : (
                <Meters of={n} rows={r.missing.map((s) => ({ name: s.name, count: s.count }))} />
              )}
              <p className="small muted">From the skills in your profile. Add the ones you have to see a truer list.</p>
            </Section>
          )}

          <Section title="Who posts" of={n}>
            <Meters
              of={n}
              rows={[
                { name: 'Employer', count: r.hiring.direct_employer },
                { name: 'Agency', count: r.hiring.recruitment_agency },
                { name: 'Not clear', count: r.hiring.unspecified },
              ]}
            />
            {r.hiring.agencies.length > 0 && <p className="small muted">Agencies: {namesText(r.hiring.agencies)}</p>}
          </Section>

          <Section title="Support for movers" of={n}>
            <ul className="plain small">
              <li>
                Visa sponsorship offered in {r.visa.offered} of {n}
                {r.visa.notOffered > 0 && `, ruled out in ${r.visa.notOffered}`}
              </li>
              <li>
                Relocation help offered in {r.relocation.offered} of {n}
              </li>
            </ul>
          </Section>
        </>
      )}

      {r.companies.some((c) => c.count > 1) && (
        <Section title="Companies with several jobs">
          <p className="small">{namesText(r.companies.filter((c) => c.count > 1))}</p>
        </Section>
      )}

      <Section title={r.fit ? 'The jobs, best fit first' : 'The jobs, newest first'}>
        <JobTable rows={r.rows} withFit={r.fit !== null} />
      </Section>
    </article>
  );
}

function openedText(r: Report) {
  const parts = [`${r.opened} opened`];
  if (r.merged > 0) parts.push(`${r.merged} ${r.merged === 1 ? 'duplicate' : 'duplicates'} counted once (reposts, other sites)`);
  if (r.applied > 0) parts.push(`${r.applied} applied`);
  return parts.join(' · ');
}

const levelsText = (levels: Report['german']['levels']) =>
  levels.length === 0 ? undefined : `Levels: ${levels.map((l) => `${l.level === 'native' ? 'native' : l.level} ×${l.count}`).join(', ')}`;

const namesText = (names: { name: string; count: number }[]) => names.map((x) => (x.count > 1 ? `${x.name} (${x.count})` : x.name)).join(', ');

const GERMAN_SHORT = { required: 'Required', implicit: 'Implied', nice_to_have: 'A plus', none: 'No' } as const;

function germanText(g: ReportRow['german']) {
  if (!g) return '–';
  const level = g.level && g.requirement !== 'none' ? ` ${g.level === 'native' ? 'native' : g.level}` : '';
  return `${GERMAN_SHORT[g.requirement]}${level}`;
}

/** The numbers above, job by job: also the table view of the bars. */
function JobTable({ rows, withFit }: { rows: ReportRow[]; withFit: boolean }) {
  return (
    <div className="table-wrap">
      <table className="jobs small">
        <thead>
          <tr>
            <th>Job</th>
            <th>German</th>
            <th>Workplace</th>
            <th className="num">Salary</th>
            {withFit && <th className="num">Fit</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>
                <a href={row.url} target="_blank" rel="noreferrer">
                  {row.title}
                </a>
                <div className="muted">
                  {[
                    row.company,
                    row.agency && 'agency',
                    row.postings > 1 && `${row.postings} postings`,
                    row.applied && 'applied',
                    row.german === null && 'not analysed',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </td>
              <td>{germanText(row.german)}</td>
              <td>{row.workplace === null ? '–' : label(row.workplace)}</td>
              <td className="num">{row.salary === null ? '–' : eur(row.salary)}</td>
              {withFit && <td className="num">{row.fit ?? '–'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Salary({ report: r }: { report: Report }) {
  const { stated, values, median, blueCard } = r.salary;
  if (stated === 0) return <p className="small muted">None of these jobs states a salary.</p>;
  return (
    <ul className="plain small">
      <li>
        {stated} of {r.analysed} state a salary
      </li>
      {median !== null ? (
        <li>
          Median {eur(median)} a year, from {eur(values[0]!)} to {eur(values.at(-1)!)}
        </li>
      ) : (
        <li>
          {values.map(eur).join(', ')} a year (a median needs {MIN_FOR_MEDIAN})
        </li>
      )}
      <li>
        {blueCard.reached} of {stated} start at or above the Blue Card threshold for IT jobs (€
        {Math.round(blueCard.threshold).toLocaleString('en')}, {blueCard.year})
      </li>
      <li className="muted">The middle of each range, per year. Monthly salaries count ×12; hourly rates are left out.</li>
    </ul>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      <div className="tile-sub">{sub}</div>
    </div>
  );
}

function Section({ title, of, children }: { title: string; of?: number; children: ReactNode }) {
  return (
    <section className="report-section">
      <h3>
        {title}
        {of !== undefined && <span className="of"> · of {jobsText(of)}</span>}
      </h3>
      {children}
    </section>
  );
}

type Row = { name: string; count: number; extra?: string };

function Meters({ rows, of }: { rows: Row[]; of: number }) {
  return (
    <ul className="meters">
      {rows.map((row) => {
        const share = pct(row.count, of);
        const text = `${row.name}: ${row.count} of ${of} (${share}%)${row.extra ? `. ${row.extra}` : ''}`;
        return (
          <li key={row.name} title={text} aria-label={text}>
            <span className="meter-name">
              {row.name}
              {row.extra && <span className="meter-extra">{row.extra}</span>}
            </span>
            <span className="meter-track" aria-hidden="true">
              {row.count > 0 && <span className="meter-fill" style={{ width: `${Math.max(share, 2)}%` }} />}
            </span>
            <span className="meter-figure" aria-hidden="true">
              {row.count}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
