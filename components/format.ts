import type { JobAnalysis } from '@/core/analysis';

const LABELS: Record<string, string> = {
  // seniority
  intern: 'Intern',
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead',
  principal: 'Principal',
  // workplace
  onsite: 'On-site',
  hybrid: 'Hybrid',
  remote: 'Remote',
  // contract
  permanent: 'Permanent',
  fixed_term: 'Fixed-term',
  freelance: 'Freelance',
  internship: 'Internship',
  working_student: 'Working student',
  // requirements
  required: 'Required',
  nice_to_have: 'Nice to have',
  implicit: 'Implicit',
  none: 'Not needed',
  // support
  offered: 'Offered',
  not_offered: 'Not offered',
  not_mentioned: 'Not mentioned',
  unspecified: 'Not stated',
};

export const label = (value: string | null) => (value === null ? 'Not stated' : (LABELS[value] ?? value));

/** Values that mean "the posting says nothing": shown muted, never flagged. */
export const isEmpty = (value: unknown) => value === null || value === 'unspecified' || value === 'not_mentioned';

const PERIOD = { year: 'year', month: 'month', hour: 'hour' } as const;

export function formatSalary({ min, max, currency, period }: JobAnalysis['salary']['value']): string | null {
  if (min === null && max === null) return null;
  const money = (n: number) =>
    currency
      ? new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
      : n.toLocaleString('en');
  const range = min !== null && max !== null ? `${money(min)} – ${money(max)}` : min !== null ? `from ${money(min)}` : `up to ${money(max!)}`;
  return period ? `${range} / ${PERIOD[period]}` : range;
}
