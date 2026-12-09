import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { recordSeen, setApplied } from '@/core/history';
import { job } from '@/core/fixtures';
import { createHistoryWriter, historyItem } from './history-store';

describe('createHistoryWriter', () => {
  beforeEach(() => fakeBrowser.reset());

  it('applies quick updates one after the other, losing none', async () => {
    const write = createHistoryWriter();
    await Promise.all([
      write((h) => recordSeen(h, { ...job(), jobId: '1' }, 1)),
      write((h) => recordSeen(h, { ...job(), jobId: '2' }, 2)),
      write((h) => setApplied(h, 'linkedin:1', 3)),
    ]);
    const history = await historyItem.getValue();
    expect(Object.keys(history).sort()).toEqual(['linkedin:1', 'linkedin:2']);
    expect(history['linkedin:1']!.appliedAt).toBe(3);
  });

  it('keeps going after a failed update', async () => {
    const write = createHistoryWriter();
    await expect(
      write(() => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await write((h) => recordSeen(h, job(), 1));
    expect(Object.keys(await historyItem.getValue())).toEqual(['linkedin:4000000001']);
  });
});
