import { describe, expect, it } from 'vitest';
import { extraction } from '../fixtures';
import { ExtractionSchema } from '../schema';
import { AnthropicProvider } from './anthropic';
import { LlmError } from './provider';

type Reply = { status?: number; body: unknown };

/** A fetch that answers with the given replies in order and records requests. */
function fakeFetch(replies: Reply[]) {
  const requests: any[] = [];
  const fn = (async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    const reply = replies[requests.length - 1] ?? replies.at(-1)!;
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  return { fn, requests };
}

const message = (stopReason: string, text = JSON.stringify(extraction())) => ({
  body: {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 400 },
  },
});

const apiError = (status: number, message: string) => ({
  status,
  body: { type: 'error', error: { type: 'error', message } },
});

const provider = (replies: Reply[]) => {
  const fetch = fakeFetch(replies);
  return { provider: new AnthropicProvider({ apiKey: 'sk-ant-test', fetch: fetch.fn }), requests: fetch.requests };
};

const prompt = { system: 'system', user: '<job_posting>\nx\n</job_posting>', schema: ExtractionSchema };

describe('AnthropicProvider', () => {
  it('sends Haiku, low effort, thinking off and the JSON schema, and returns the parsed extraction', async () => {
    const { provider: p, requests } = provider([message('end_turn')]);
    const result = await p.extract(prompt);

    expect(result.output).toEqual(extraction());
    expect(result.usage).toEqual({ inputTokens: 1000, outputTokens: 400, cacheReadTokens: 0, cacheWriteTokens: 0 });
    expect(result.servedModel).toBe('claude-haiku-5-5');
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      model: 'claude-haiku-5-5',
      system: [{ type: 'text', text: 'system', cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: prompt.user }],
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
    expect(requests[0].output_config.format.schema.properties.german).toBeDefined();
  });

  it('retries once with more room when the answer is cut off', async () => {
    const { provider: p, requests } = provider([message('max_tokens', '{"title":'), message('end_turn')]);
    const result = await p.extract(prompt);

    expect(requests.map((r) => r.max_tokens)).toEqual([8000, 16000]);
    expect(result.usage).toEqual({ inputTokens: 2000, outputTokens: 800, cacheReadTokens: 0, cacheWriteTokens: 0 });
  });

  it('gives up after two cut-off answers', async () => {
    const { provider: p } = provider([message('max_tokens', '{')]);
    await expect(p.extract(prompt)).rejects.toMatchObject({ code: 'truncated' });
  });

  it('retries a refusal once, then reports it', async () => {
    const ok = provider([message('refusal', ''), message('end_turn')]);
    await expect(ok.provider.extract(prompt)).resolves.toBeDefined();
    expect(ok.requests).toHaveLength(2);

    const refused = provider([message('refusal', '')]);
    await expect(refused.provider.extract(prompt)).rejects.toMatchObject({ code: 'refused' });
  });

  it.each([
    [401, 'invalid x-api-key', 'invalid_key'],
    [400, 'Your credit balance is too low to access the Anthropic API.', 'no_credit'],
    [400, 'messages: field required', 'unknown'],
  ])('maps HTTP %i "%s" to %s', async (status, text, code) => {
    const { provider: p } = provider([apiError(status, text)]);
    const error = await p.extract(prompt).catch((e) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.code).toBe(code);
  });
});

describe('AnthropicProvider settings', () => {
  it('sends the chosen effort and thinking mode, and sums cache tokens', async () => {
    const reply = message('end_turn');
    (reply.body.usage as any) = { input_tokens: 900, output_tokens: 300, cache_read_input_tokens: 3500, cache_creation_input_tokens: 0 };
    const fetch = fakeFetch([reply]);
    const p = new AnthropicProvider({ apiKey: 'sk-ant-test', effort: 'medium', thinking: 'adaptive', fetch: fetch.fn });
    const result = await p.extract(prompt);

    expect(fetch.requests[0]).toMatchObject({ thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } });
    expect(result.usage).toEqual({ inputTokens: 900, outputTokens: 300, cacheReadTokens: 3500, cacheWriteTokens: 0 });
  });
});

describe('AnthropicProvider output check', () => {
  it('rejects JSON that does not fit the schema', async () => {
    const { provider: p } = provider([message('end_turn', '{"title": 1}')]);
    await expect(p.extract(prompt)).rejects.toMatchObject({ code: 'invalid_output' });
  });
});
