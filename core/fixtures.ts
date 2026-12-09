// Shared test data. Synthetic: no real posting or company.
import type { Profile } from './profile';
import type { Extraction } from './schema';
import type { SeenJob } from './types';

export const POSTING_EN = `Senior Full-Stack Engineer (m/w/d)
Acme Mobility GmbH · Nuremberg, Bavaria, Germany · 3 days ago
Hybrid  Full-time
About the job
We are looking for a Senior Full-Stack Engineer to join our product team in Nuremberg.
You will build our booking platform with TypeScript, React and NestJS on AWS.
What you bring:
- 5+ years of experience with TypeScript and React
- Experience with NestJS and AWS
- Kubernetes is a plus
- Very good English; German is a plus
What we offer:
- 70.000 – 85.000 € per year
- 2 office days per week, the rest remote within Germany
- Unbefristeter Vertrag, 30 days of vacation
Questions? Write to jobs@acme-mobility.example or call +49 911 1234567.`;

export const job = (text = POSTING_EN): SeenJob => ({
  site: 'linkedin',
  jobId: '4000000001',
  url: 'https://www.linkedin.com/jobs/view/4000000001/',
  text,
  seenAt: 0,
});

export const extraction = (overrides: Partial<Extraction> = {}): Extraction => ({
  title: 'Senior Full-Stack Engineer (m/w/d)',
  company: 'Acme Mobility GmbH',
  hiringParty: { value: 'direct_employer', quote: 'We are looking for a Senior Full-Stack Engineer to join our product team' },
  seniority: { value: 'senior', quote: 'Senior Full-Stack Engineer' },
  workplace: { value: 'hybrid', detail: '2 office days per week', quote: '2 office days per week, the rest remote within Germany' },
  location: { value: 'Nuremberg', quote: 'Nuremberg, Bavaria, Germany' },
  contract: { value: 'permanent', quote: 'Unbefristeter Vertrag' },
  salary: { min: 70000, max: 85000, currency: 'EUR', period: 'year', quote: '70.000 – 85.000 € per year' },
  stack: [
    { name: 'TypeScript', requirement: 'required', quote: '5+ years of experience with TypeScript and React' },
    { name: 'Kubernetes', requirement: 'nice_to_have', quote: 'Kubernetes is a plus' },
  ],
  german: { requirement: 'nice_to_have', level: null, evidence: ['German is a plus'] },
  english: { requirement: 'required', quote: 'Very good English' },
  visaSponsorship: { value: 'not_mentioned', quote: null },
  relocation: { value: 'not_mentioned', quote: null },
  ...overrides,
});

/** A profile that fits POSTING_EN well. */
export const profile = (overrides: Partial<Profile> = {}): Profile => ({
  skills: ['TypeScript', 'React', 'NestJS', 'AWS Lambda', 'PostgreSQL'],
  seniority: 'senior',
  yearsOfExperience: 6,
  german: 'B1',
  english: 'C1',
  workplaces: ['remote', 'hybrid'],
  locations: ['Nürnberg'],
  minSalary: 70000,
  needsVisa: false,
  contracts: ['permanent'],
  ...overrides,
});
