import { storage } from '#imports';
import type { History } from '@/core/history';

// One item for the whole history: the "seen before" notices compare a job with
// all others (same company, same title), so they need everything at once.
// 3,000 records are ~1 MB, well inside storage.local's 10 MB.
export const historyItem = storage.defineItem<History>('local:history', { fallback: {} });

/**
 * Read-modify-write, one at a time. Only the background writes the history;
 * this queue keeps two quick updates (a job seen twice, "applied" clicked while
 * a job is recorded) from overwriting each other.
 */
export function createHistoryWriter() {
  let queue: Promise<unknown> = Promise.resolve();
  return (change: (history: History) => History): Promise<History> => {
    const next = queue.then(async () => {
      const updated = change(await historyItem.getValue());
      await historyItem.setValue(updated);
      return updated;
    });
    queue = next.catch(() => {});
    return next;
  };
}
