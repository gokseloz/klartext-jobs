import type { JobAnalysis } from './analysis';
import { yearlySalary } from './salary';

// EU Blue Card salary thresholds in Germany, § 18g (1) AufenthG: 50% of the
// year's contribution ceiling of the statutory pension insurance
// (Beitragsbemessungsgrenze), or 45.3% for shortage occupations (ISCO-08
// groups 132–134, 21, 221, 222, 225, 226, 23, 25; 25 is ICT professionals,
// i.e. most software jobs) and for graduates of the last three years.
//
// The ceiling changes every January. Add the new year when the
// Sozialversicherungs-Rechengrößenverordnung is published (usually November).
// Until then the last known year is used and the panel says which one.

export const BLUE_CARD = {
  /** Beitragsbemessungsgrenze, allgemeine Rentenversicherung, per year in EUR. */
  pensionCeiling: {
    2025: 96_600,
    2026: 101_400, // SV-Rechengrößenverordnung 2026, BGBl. 2025 I Nr. 278
  } as Record<number, number>,
  generalShare: 0.5,
  shortageShare: 0.453,
  source: 'https://www.gesetze-im-internet.de/aufenthg_2004/__18g.html',
} as const;

export type BlueCardThresholds = {
  /** The year the numbers are for: can be older than `forYear`. */
  year: number;
  general: number;
  /** Shortage occupations incl. IT, and recent graduates. */
  shortage: number;
};

export function blueCardThresholds(forYear: number): BlueCardThresholds {
  const known = Object.keys(BLUE_CARD.pensionCeiling).map(Number).sort((a, b) => a - b);
  const year = known.filter((y) => y <= forYear).at(-1) ?? known[0]!;
  const ceiling = BLUE_CARD.pensionCeiling[year]!;
  return {
    year,
    general: Math.round(ceiling * BLUE_CARD.generalShare * 100) / 100,
    shortage: Math.round(ceiling * BLUE_CARD.shortageShare * 100) / 100,
  };
}

export type BlueCardCheck = {
  /**
   * - both: the whole range is above the general threshold.
   * - shortage: the whole range is above the lower threshold only.
   * - partly: part of the range is above the lower threshold.
   * - below: the whole range is below both.
   */
  status: 'both' | 'shortage' | 'partly' | 'below';
  text: string;
  thresholds: BlueCardThresholds;
  /** True when the thresholds are from an earlier year than `now`. */
  outdated: boolean;
};

const eur = (n: number) => `€${Math.round(n).toLocaleString('en')}`;

/** The posting's salary against the Blue Card thresholds; null if it states none. */
export function checkBlueCard(salary: JobAnalysis['salary']['value'], now = new Date()): BlueCardCheck | null {
  const yearly = yearlySalary(salary);
  if (!yearly) return null;
  const thresholds = blueCardThresholds(now.getFullYear());
  const { general, shortage } = thresholds;
  // "up to 85K" says nothing about the bottom: only the top can be compared.
  const low = yearly.bottom ?? 0;
  const high = yearly.top;

  let status: BlueCardCheck['status'];
  let text: string;
  if (low >= general) {
    status = 'both';
    text = `Above both thresholds (${eur(general)}, and ${eur(shortage)} for IT and other shortage jobs)`;
  } else if (low >= shortage) {
    status = 'shortage';
    text = `Above the ${eur(shortage)} threshold for IT and other shortage jobs, below the general ${eur(general)}`;
  } else if (high >= shortage) {
    status = 'partly';
    text =
      yearly.bottom === null
        ? `Only the top of the range is known; it reaches the ${eur(shortage)} threshold for IT jobs`
        : `The lower end is below the ${eur(shortage)} threshold for IT jobs: depends on the offer`;
  } else {
    status = 'below';
    text = `Below the ${eur(shortage)} threshold for IT and other shortage jobs`;
  }
  return { status, text, thresholds, outdated: thresholds.year < now.getFullYear() };
}
