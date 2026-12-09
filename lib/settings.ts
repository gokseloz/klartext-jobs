import { storage } from '#imports';
import type { Profile } from '@/core/profile';

// Local, not sync: the key must not be copied to Google's servers with the
// user's other Chrome data. Web pages can't read extension storage.
export const apiKeySetting = storage.defineItem<string>('local:apiKey', { fallback: '' });

/** Analyse every job the user opens, without a click. On by default. */
export const autoAnalyzeSetting = storage.defineItem<boolean>('local:autoAnalyze', { fallback: true });

/**
 * The user's profile for the fit score. Local like the key: it is personal
 * data. The CV it was read from is not kept.
 */
export const profileSetting = storage.defineItem<Profile | null>('local:profile', { fallback: null });
