import { jobPostingJsonLd } from '@/core/site-text';
import type { XingPage } from '@/core/xing';

// The posting's own text is ~1K characters at least; less means it is still rendering.
const MIN_DESCRIPTION_CHARS = 200;

/**
 * The job on a XING job page, or null while it is still rendering and on pages
 * without the posting (external ads, expired jobs).
 *
 * Anchors on XING's `data-testid` attributes. The header's facts have no hooks
 * of their own, so its lines are read as text and `xingFacts` picks them.
 */
export function readXingPage(doc: Document): XingPage | null {
  const text = (id: string) => doc.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.innerText.trim() || null;
  const title = text('job-details-title');
  const company = text('job-details-company-info-name');
  const description = text('expandable-content');
  if (!title || !company || !description || description.length < MIN_DESCRIPTION_CHARS) return null;

  const ld = jobPostingJsonLd(doc.querySelectorAll('script[type="application/ld+json"]'));
  return {
    title,
    company,
    header: (text('job-details-header') ?? '').split('\n'),
    locations: jsonLdLocations(ld?.jobLocation),
    datePosted: typeof ld?.datePosted === 'string' ? ld.datePosted : null,
    description,
  };
}

function jsonLdLocations(jobLocation: unknown): string[] {
  const places = Array.isArray(jobLocation) ? jobLocation : [jobLocation];
  return places
    .map((p) => (p as { address?: { addressLocality?: unknown } } | null)?.address?.addressLocality)
    .filter((l): l is string => typeof l === 'string');
}
