import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import { LlmError, type LlmProvider, type LlmUsage, type StructuredPrompt, type StructuredResult } from './provider';

export const DEFAULT_MODEL = 'claude-haiku-5-5';
export type Effort = 'low' | 'medium' | 'high';
export type Thinking = 'adaptive' | 'disabled';
// Extraction, not reasoning. The eval (eval/REPORT.md) found thinking off at
// low effort as accurate as adaptive thinking at low or medium effort, at the
// cost and speed of low and half the output tokens of medium.
const EFFORT: Effort = 'low';
const THINKING: Thinking = 'disabled';
// Thinking counts toward max_tokens; the JSON itself is ~1–2K tokens.
const MAX_TOKENS = 8_000;

type Options = {
  apiKey: string;
  model?: string;
  /** The eval compares settings; the extension uses the defaults. */
  effort?: Effort;
  /** Haiku 5.5 accepts `disabled` only at effort high or below. */
  thinking?: Thinking;
  /** For tests: replaces the network. */
  fetch?: typeof fetch;
};

export class AnthropicProvider implements LlmProvider {
  readonly model: string;
  readonly effort: Effort;
  readonly thinking: Thinking;
  private readonly client: Anthropic;

  constructor({ apiKey, model = DEFAULT_MODEL, effort = EFFORT, thinking = THINKING, fetch }: Options) {
    this.model = model;
    this.effort = effort;
    this.thinking = thinking;
    this.client = new Anthropic({
      apiKey,
      // The user's own key, kept in the extension's local storage and sent only
      // from the service worker. There is no backend that could hold it instead.
      dangerouslyAllowBrowser: true,
      fetch,
    });
  }

  async extract<T>({ system, user, schema }: StructuredPrompt<T>): Promise<StructuredResult<T>> {
    const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
    let maxTokens = MAX_TOKENS;

    // The SDK already retries 429 and 5xx. This loop retries only what the SDK
    // can't: a refusal (once, as-is) and a response cut off by max_tokens (once,
    // with twice the room).
    for (let attempt = 1; ; attempt++) {
      const response = await this.call(system, user, schema, maxTokens);
      usage.inputTokens += response.usage.input_tokens;
      usage.outputTokens += response.usage.output_tokens;
      usage.cacheReadTokens = (usage.cacheReadTokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0);
      usage.cacheWriteTokens = (usage.cacheWriteTokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0);
      const last = attempt === 2;

      if (response.stop_reason === 'refusal') {
        if (last) throw new LlmError('refused', 'The model declined to analyse this posting.');
        continue;
      }
      if (response.stop_reason === 'max_tokens') {
        if (last) throw new LlmError('truncated', 'The answer was cut off before it was complete.');
        maxTokens *= 2;
        continue;
      }
      return { output: parseOutput(response, schema), usage, servedModel: response.model };
    }
  }

  // `create`, not `parse`: `parse` throws on the half-written JSON of a cut-off
  // answer before stop_reason can be checked.
  private async call<T>(system: string, user: string, schema: z.ZodType<T>, maxTokens: number) {
    try {
      return await this.client.messages.create({
        model: this.model,
        max_tokens: maxTokens,
        // The system prompt and the schema are the same for every posting
        // (~3.5K tokens for jobs). Cached, they cost 0.1x on the next posting within 5
        // minutes; the first write costs 1.25x.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }],
        thinking: { type: this.thinking },
        output_config: { effort: this.effort, format: zodOutputFormat(schema) },
      });
    } catch (error) {
      throw toLlmError(error);
    }
  }
}

/** The JSON answer, checked against the schema. */
function parseOutput<T>(response: Anthropic.Message, schema: z.ZodType<T>): T {
  const text = response.content.find((block) => block.type === 'text')?.text ?? '';
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new LlmError('invalid_output', 'The model returned an answer that does not fit the schema.');
  return result.data;
}

/** Maps SDK errors to the cases the side panel explains. */
export function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new LlmError('invalid_key', 'The API key was rejected.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new LlmError('rate_limited', 'Too many requests. Try again in a minute.');
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new LlmError('overloaded', 'Anthropic\'s API is busy or down. Try again later.');
  }
  // An empty balance is a plain 400 with no dedicated error type, so this one
  // case is recognised by its message.
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) {
    return new LlmError('no_credit', 'The API account has no credit left.');
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LlmError('network', 'Could not reach Anthropic\'s API.');
  }
  if (error instanceof Anthropic.APIError) {
    return new LlmError('unknown', `API error ${error.status ?? ''}: ${error.message}`.trim());
  }
  return new LlmError('unknown', error instanceof Error ? error.message : String(error));
}

/** Cheap call that proves a key works: reads the model's metadata. */
export async function testApiKey(apiKey: string, model = DEFAULT_MODEL): Promise<void> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 });
  try {
    await client.models.retrieve(model);
  } catch (error) {
    throw toLlmError(error);
  }
}
