import { describe, expect, it } from 'vitest';
import { blueCardThresholds, checkBlueCard } from './bluecard';

const NOW = new Date(2026, 5, 1);
const salary = (min: number | null, max: number | null, period: 'year' | 'month' | 'hour' | null = 'year', currency: string | null = 'EUR') => ({
  min,
  max,
  currency,
  period,
});

describe('blueCardThresholds', () => {
  it('computes 2026 from the pension ceiling (€101,400)', () => {
    expect(blueCardThresholds(2026)).toEqual({ year: 2026, general: 50_700, shortage: 45_934.2 });
  });

  it('matches the published 2025 values', () => {
    expect(blueCardThresholds(2025)).toEqual({ year: 2025, general: 48_300, shortage: 43_759.8 });
  });

  it('falls back to the last known year', () => {
    expect(blueCardThresholds(2030).year).toBe(2026);
  });
});

describe('checkBlueCard', () => {
  it.each([
    [salary(70_000, 85_000), 'both'],
    [salary(50_700, 60_000), 'both'],
    [salary(48_000, 55_000), 'shortage'],
    [salary(40_000, 55_000), 'partly'],
    [salary(null, 85_000), 'partly'],
    [salary(30_000, 42_000), 'below'],
    [salary(4_500, null, 'month'), 'both'], // from €4,500 a month = €54,000 a year
    [salary(3_900, null, 'month'), 'shortage'], // €46,800 a year
  ])('%o → %s', (s, status) => {
    expect(checkBlueCard(s, NOW)?.status).toBe(status);
  });

  it('says nothing without a comparable yearly salary', () => {
    expect(checkBlueCard(salary(null, null), NOW)).toBeNull();
    expect(checkBlueCard(salary(25, 30, 'hour'), NOW)).toBeNull();
    expect(checkBlueCard(salary(60_000, 70_000, 'year', 'USD'), NOW)).toBeNull();
  });

  it('flags thresholds from an earlier year', () => {
    expect(checkBlueCard(salary(70_000, 80_000), new Date(2027, 0, 5))).toMatchObject({ outdated: true, thresholds: { year: 2026 } });
    expect(checkBlueCard(salary(70_000, 80_000), NOW)?.outdated).toBe(false);
  });

  it('names both thresholds in the text', () => {
    expect(checkBlueCard(salary(48_000, 55_000), NOW)?.text).toBe(
      'Above the €45,934 threshold for IT and other shortage jobs, below the general €50,700',
    );
  });
});
