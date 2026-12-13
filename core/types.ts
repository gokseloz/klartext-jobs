import type { Profile } from './profile';

/** A job posting as the user saw it on a job site. */
export type SeenJob = {
  site: 'linkedin' | 'stepstone' | 'xing';
  /** The site's own ID for the posting, e.g. LinkedIn's `4498891475`. */
  jobId: string;
  url: string;
  /** Visible text of the job: header (company, title, facts and posting age) and description. */
  text: string;
  /** Epoch milliseconds. */
  seenAt: number;
};

/** Content script → background. */
export type JobSeenMessage = { type: 'job:seen'; job: SeenJob };

/** Side panel → background: analyse the job in this tab now. */
export type AnalyzeMessage = { type: 'analysis:run'; tabId: number; force?: boolean };

/** Options page → background: check a key before saving it. */
export type TestKeyMessage = { type: 'key:test'; apiKey: string };
export type TestKeyResult = { ok: true } | { ok: false; message: string };

/** Options page → background: draft a profile from a CV. */
export type ProfileFromCvMessage = { type: 'profile:fromCv'; cv: string; keep: Partial<Profile> };
export type ProfileFromCvResult = { ok: true; profile: Profile } | { ok: false; message: string };

/** Side panel → background: mark the job as applied, or undo it. */
export type AppliedMessage = { type: 'history:applied'; site: SeenJob['site']; jobId: string; applied: boolean };

/** Options page → background: delete the job history and cached analyses. */
export type ClearDataMessage = { type: 'data:clear' };

export type Message = JobSeenMessage | AnalyzeMessage | TestKeyMessage | ProfileFromCvMessage | AppliedMessage | ClearDataMessage;
