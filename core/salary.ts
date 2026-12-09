import type { JobAnalysis } from './analysis';

/**
 * The range per year in EUR, or null if it can't be compared. `bottom` is null
 * for "up to 85K". Used by the fit score and the Blue Card check.
 */
export function yearlySalary(s: JobAnalysis['salary']['value']): { bottom: number | null; top: number } | null {
  const top = s.max ?? s.min;
  if (top === null) return null;
  if (s.currency && s.currency.toUpperCase() !== 'EUR') return null;
  // Hourly rates depend on hours; freelance rates are not a salary.
  if (s.period === 'hour') return null;
  const bottom = s.min;
  if (s.period === 'month') return { bottom: bottom === null ? null : bottom * 12, top: top * 12 };
  // No period: amounts that look monthly (under 15,000) are not guessed at.
  if (s.period === null && top < 15_000) return null;
  return { bottom, top };
}
