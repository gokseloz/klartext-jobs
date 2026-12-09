import { storage } from '#imports';
import type { SeenJob } from '@/core/types';

// The latest job seen in each tab. Session storage is cleared when the browser
// closes and, by default, can't be read by content scripts: only the background
// writes here and only the side panel reads.
const key = (tabId: number) => `session:currentJob:${tabId}` as const;

export const getCurrentJob = (tabId: number) => storage.getItem<SeenJob>(key(tabId));

export const setCurrentJob = (tabId: number, job: SeenJob) => storage.setItem(key(tabId), job);

export const clearCurrentJob = (tabId: number) => storage.removeItem(key(tabId));

export const watchCurrentJob = (tabId: number, onChange: (job: SeenJob | null) => void) =>
  storage.watch<SeenJob>(key(tabId), onChange);
