import type { JobAnalysis } from '@/core/analysis';
import type { History } from '@/core/history';
import type { Profile } from '@/core/profile';

// Shared by the demo page and scripts/demo-data.ts, which writes data.json.

/** The demo's "today": the history is dated relative to it, and it picks the Blue Card year. */
export const DEMO_NOW = Date.UTC(2026, 11, 9, 11);

export type DemoData = {
  /** The eval run the analyses come from. */
  run: string;
  history: History;
  analyses: JobAnalysis[];
  /** Posting text by job ID, as the content script would have read it. */
  postings: Record<string, string>;
};

/** Links in the notices and the report table open the job in the demo. */
export const demoUrl = (jobId: string) => `?job=${encodeURIComponent(jobId)}`;

/** A made-up senior full-stack developer living in Nuremberg. */
export const DEMO_PROFILE: Profile = {
  skills: ['TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'NestJS', 'GraphQL', 'PostgreSQL', 'AWS', 'AWS Lambda', 'Docker', 'CI/CD', 'Jest'],
  seniority: 'senior',
  yearsOfExperience: 6,
  german: 'B1',
  english: 'C1',
  workplaces: ['hybrid', 'remote'],
  locations: ['Nuremberg', 'Munich'],
  minSalary: 70000,
  needsVisa: false,
  contracts: ['permanent'],
};
