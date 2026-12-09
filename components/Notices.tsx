import type { JobRecord, Notice } from '@/core/history';

// Pure presentation, like JobCard: the demo page shows notices from a saved
// history. `onApplied` is left out there, which hides the button.

type Props = {
  notices: Notice[];
  record?: JobRecord | null;
  onApplied?: (applied: boolean) => void;
};

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function Notices({ notices, record, onApplied }: Props) {
  if (notices.length === 0 && !onApplied) return null;
  return (
    <section className="notices" aria-label="From your history">
      {notices.map((n) => (
        <div key={n.kind} className={`notice-line tone-${n.tone === 'warn' ? 'warn' : 'ok'}`}>
          <span>{n.text}</span>
          {n.jobs.length > 0 && (
            <ul className="small">
              {n.jobs.map((j) => (
                <li key={j.url}>
                  <a href={j.url} target="_blank" rel="noreferrer">
                    {j.title}
                  </a>{' '}
                  <span className="muted">· {day(j.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {onApplied && record && (
        <div className="applied small">
          {record.appliedAt === null ? (
            <button onClick={() => onApplied(true)}>Mark as applied</button>
          ) : (
            <>
              <span>✓ Applied on {day(record.appliedAt)}</span>
              <button className="link" onClick={() => onApplied(false)}>
                Undo
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
