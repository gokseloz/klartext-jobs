import type { z } from 'zod';

/**
 * Tokens of one analysis, summed over retries. `inputTokens` is the uncached
 * part only: the API reports cache reads and writes separately, and they are
 * billed at 0.1x and 1.25x the input rate.
 */
export type LlmUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

/** A prompt and the JSON schema the answer must fit. */
export type StructuredPrompt<T> = { system: string; user: string; schema: z.ZodType<T> };

export type StructuredResult<T> = {
  output: T;
  usage: LlmUsage;
  /** The model that answered, as reported by the API. The eval checks it. */
  servedModel?: string;
};

/**
 * One model behind one interface. The MVP has only Claude; Chrome's built-in
 * model (Gemini Nano) is planned as the second, key-free provider.
 *
 * The provider knows nothing about jobs or CVs: the caller brings the schema.
 * The same call reads a posting (schema.ts) and a CV (profile.ts).
 */
export interface LlmProvider {
  readonly model: string;
  extract<T>(prompt: StructuredPrompt<T>): Promise<StructuredResult<T>>;
}

export type LlmErrorCode =
  | 'no_key'
  | 'invalid_key'
  | 'no_credit'
  | 'rate_limited'
  | 'overloaded'
  | 'refused'
  | 'truncated'
  | 'invalid_output'
  | 'network'
  | 'unknown';

/** A failure the side panel can explain to the user. */
export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}
