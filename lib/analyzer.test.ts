import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { extraction, job } from '@/core/fixtures';
import { LlmError, type LlmProvider } from '@/core/llm/provider';
import { PROMPT_VERSION } from '@/core/prompt';
import { getAnalysisState, getCachedAnalysis } from './analysis-store';
import { createAnalyzer } from './analyzer';
import { setCurrentJob } from './current-job';

const TAB = 7;

// Untyped on purpose: the fake always answers with a job extraction.
type FakeExtract = (...args: any[]) => Promise<any>;

function setup(extract: FakeExtract = async () => ({ output: extraction(), usage: { inputTokens: 1, outputTokens: 1 } })) {
  const provider = { model: 'fake-model', extract: vi.fn(extract) as LlmProvider['extract'] & ReturnType<typeof vi.fn> };
  const analyzer = createAnalyzer({ model: 'fake-model', getProvider: async () => provider });
  return { provider, analyzer };
}

describe('createAnalyzer', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await setCurrentJob(TAB, job());
  });

  it('analyses, caches and shows the result', async () => {
    const { provider, analyzer } = setup();
    await analyzer.run(TAB, job());

    expect(provider.extract).toHaveBeenCalledOnce();
    expect(await getAnalysisState(TAB)).toMatchObject({ jobId: '4000000001', status: 'done', analysis: { title: extraction().title } });
    expect(await getCachedAnalysis(job(), PROMPT_VERSION, 'fake-model')).not.toBeNull();
  });

  it('uses the cache instead of calling the API again', async () => {
    const { provider, analyzer } = setup();
    await analyzer.run(TAB, job());
    await analyzer.run(TAB, job());
    expect(provider.extract).toHaveBeenCalledOnce();
  });

  it('skips the cache when forced', async () => {
    const { provider, analyzer } = setup();
    await analyzer.run(TAB, job());
    await analyzer.run(TAB, job(), { force: true });
    expect(provider.extract).toHaveBeenCalledTimes(2);
  });

  it('makes one API call when the same job is reported twice while loading', async () => {
    const { provider, analyzer } = setup();
    await Promise.all([analyzer.run(TAB, job()), analyzer.run(TAB, job())]);
    expect(provider.extract).toHaveBeenCalledOnce();
  });

  it('asks for a key when there is none', async () => {
    const analyzer = createAnalyzer({ model: 'fake-model', getProvider: async () => null });
    await analyzer.run(TAB, job());
    expect(await getAnalysisState(TAB)).toMatchObject({ status: 'error', code: 'no_key' });
  });

  it('shows API errors with their code', async () => {
    const { analyzer } = setup(async () => {
      throw new LlmError('invalid_key', 'The API key was rejected.');
    });
    await analyzer.run(TAB, job());
    expect(await getAnalysisState(TAB)).toEqual({
      jobId: '4000000001',
      status: 'error',
      code: 'invalid_key',
      message: 'The API key was rejected.',
    });
  });

  it('caches but does not show a result once the tab shows another job', async () => {
    let finish!: () => void;
    const { analyzer } = setup(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ output: extraction(), usage: { inputTokens: 1, outputTokens: 1 } });
        }),
    );
    const running = analyzer.run(TAB, job());
    await vi.waitFor(() => expect(finish).toBeDefined());

    await setCurrentJob(TAB, { ...job(), jobId: '4000000002' });
    finish();
    await running;

    expect(await getAnalysisState(TAB)).toMatchObject({ jobId: '4000000001', status: 'loading' });
    expect(await getCachedAnalysis(job(), PROMPT_VERSION, 'fake-model')).not.toBeNull();
  });
});

describe('createAnalyzer failures outside the API call', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await setCurrentJob(TAB, job());
  });

  it('shows an error instead of loading forever', async () => {
    const analyzer = createAnalyzer({
      model: 'fake-model',
      getProvider: async () => {
        throw new Error('SDK setup failed');
      },
    });
    await analyzer.run(TAB, job());
    expect(await getAnalysisState(TAB)).toMatchObject({ status: 'error', code: 'unknown', message: 'Error: SDK setup failed' });
  });
});

describe('createAnalyzer onAnalysis', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await setCurrentJob(TAB, job());
  });

  it('is called for new analyses, not cached ones', async () => {
    const onAnalysis = vi.fn(async () => {});
    const provider = { model: 'fake-model', extract: vi.fn(async () => ({ output: extraction(), usage: { inputTokens: 1, outputTokens: 1 } })) } as unknown as LlmProvider;
    const analyzer = createAnalyzer({ model: 'fake-model', getProvider: async () => provider, onAnalysis });
    await analyzer.run(TAB, job());
    await analyzer.run(TAB, job());
    expect(onAnalysis).toHaveBeenCalledOnce();
  });
});
