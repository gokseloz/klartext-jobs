import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { browser } from '#imports';
import { countCachedAnalyses, pruneAnalysisCache } from './analysis-store';

describe('pruneAnalysisCache', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await browser.storage.local.set({
      'analysis:linkedin:1:2:haiku': {},
      'analysis:linkedin:1:3:haiku': {},
      'analysis:linkedin:2:3:sonnet': {},
      apiKey: 'sk-ant-test',
      profile: {},
    });
  });

  it('removes analyses of other prompt versions and models, nothing else', async () => {
    expect(await pruneAnalysisCache(3, 'haiku')).toBe(1);
    expect(Object.keys(await browser.storage.local.get(null)).sort()).toEqual(['analysis:linkedin:1:3:haiku', 'apiKey', 'profile']);
  });

  it('removes all analyses on request', async () => {
    expect(await pruneAnalysisCache(3, 'haiku', { all: true })).toBe(0);
    expect(await countCachedAnalyses()).toBe(0);
    expect(await browser.storage.local.get('apiKey')).toEqual({ apiKey: 'sk-ant-test' });
  });
});
