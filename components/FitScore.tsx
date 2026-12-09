import type { Fit } from '@/core/score';

// Pure presentation, like JobCard: the demo page renders it with a demo profile.

const BAND_TEXT = { strong: 'Strong fit', good: 'Good fit', fair: 'Partial fit', weak: 'Weak fit' } as const;
const BAND_TONE = { strong: 'good', good: 'ok', fair: 'warn', weak: 'bad' } as const;
const MARK = { bad: '−', good: '✓', unknown: '?' } as const;

export function FitScore({ fit }: { fit: Fit }) {
  return (
    <section className={`fit tone-${BAND_TONE[fit.band]}`} aria-label="Fit score">
      <details>
        <summary>
          <span className="fit-score">{fit.score}</span>
          <span>
            <strong>{BAND_TEXT[fit.band]}</strong>
            <span className="small muted"> · {headline(fit)}</span>
          </span>
        </summary>
        <ul className="reasons">
          {fit.reasons.map((r) => (
            <li key={r.topic} className={`reason-${r.tone}`}>
              <span className="mark">{r.points < 0 ? r.points : MARK[r.tone]}</span>
              <span>
                {r.text}
                {!r.verified && (
                  <span className="badge" title="This rests on a quote that was not found in the posting.">
                    unverified
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="small muted">100 minus fixed penalties. Unknowns cost nothing. Computed from your profile, no AI.</p>
      </details>
    </section>
  );
}

/** One line for the closed state: the biggest problem, or that there is none. */
function headline(fit: Fit): string {
  const worst = fit.reasons.find((r) => r.tone === 'bad');
  return worst ? worst.text : 'nothing against it';
}
