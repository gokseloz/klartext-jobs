import type { StepStonePage } from '@/core/stepstone';

// The posting's own text is ~1K characters at least; less means it is still rendering.
const MIN_DESCRIPTION_CHARS = 200;

/**
 * The job on a StepStone job page, or null while it is still rendering.
 *
 * Anchors on StepStone's `data-at` attributes (their own test hooks, stable
 * across ads). `job-ad-content` holds only the employer's sections: StepStone's
 * salary estimate and commute widget sit outside it.
 */
export function readStepStonePage(doc: Document): StepStonePage | null {
  const text = (at: string) => doc.querySelector<HTMLElement>(`[data-at="${at}"]`)?.innerText.trim() || null;
  const title = text('header-job-title');
  const company = text('metadata-company-name');
  const description = text('job-ad-content');
  if (!title || !company || !description || description.length < MIN_DESCRIPTION_CHARS) return null;

  return {
    title,
    company,
    facts: ['metadata-location', 'metadata-contract-type', 'metadata-work-type', 'metadata-salary']
      .map(text)
      .filter((f): f is string => f !== null),
    online: text('metadata-online-date'),
    datePosted: jobPostingDate(doc),
    description,
  };
}

function jobPostingDate(doc: Document): string | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent ?? '');
      if (data?.['@type'] === 'JobPosting' && typeof data.datePosted === 'string') return data.datePosted;
    } catch {
      // Not ours to fix: skip it.
    }
  }
  return null;
}
