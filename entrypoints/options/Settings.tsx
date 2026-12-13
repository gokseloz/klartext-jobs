import { useEffect, useState } from 'react';
import { browser } from '#imports';
import type { ClearDataMessage, TestKeyMessage, TestKeyResult } from '@/core/types';
import { countCachedAnalyses } from '@/lib/analysis-store';
import { historyItem } from '@/lib/history-store';
import { openReport } from '@/lib/open-report';
import { apiKeySetting, autoAnalyzeSetting } from '@/lib/settings';
import { ProfileForm } from './ProfileForm';

type Status = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok'; text: string } | { kind: 'error'; text: string };

export default function Settings() {
  const [savedKey, setSavedKey] = useState('');
  const [draft, setDraft] = useState('');
  const [auto, setAuto] = useState(true);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    void apiKeySetting.getValue().then(setSavedKey);
    void autoAnalyzeSetting.getValue().then(setAuto);
  }, []);

  // The key is checked by the background, which makes every API call.
  const save = async () => {
    const apiKey = draft.trim();
    if (!apiKey) return;
    setStatus({ kind: 'busy' });
    const result: TestKeyResult = await browser.runtime.sendMessage({ type: 'key:test', apiKey } satisfies TestKeyMessage);
    if (!result.ok) return setStatus({ kind: 'error', text: result.message });
    await apiKeySetting.setValue(apiKey);
    setSavedKey(apiKey);
    setDraft('');
    setStatus({ kind: 'ok', text: 'Key works and is saved.' });
  };

  const remove = async () => {
    await apiKeySetting.removeValue();
    setSavedKey('');
    setStatus({ kind: 'ok', text: 'Key removed.' });
  };

  const toggleAuto = async (value: boolean) => {
    setAuto(value);
    await autoAnalyzeSetting.setValue(value);
  };

  return (
    <main className="settings">
      <h1>Klartext Jobs settings</h1>

      <label htmlFor="key">Anthropic API key</label>
      <p className="small muted">
        {savedKey ? `Saved: ${savedKey.slice(0, 10)}…${savedKey.slice(-4)}` : 'No key saved yet.'} Create one in the{' '}
        <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
          Anthropic Console
        </a>
        . Each analysis costs about $0.0003.
      </p>
      <input
        id="key"
        type="password"
        autoComplete="off"
        placeholder="sk-ant-…"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void save()}
      />
      <div className="row">
        <button className="primary" disabled={!draft.trim() || status.kind === 'busy'} onClick={() => void save()}>
          {status.kind === 'busy' ? 'Checking…' : 'Check and save'}
        </button>
        {savedKey && <button onClick={() => void remove()}>Remove key</button>}
        {status.kind === 'ok' && <span className="status-ok">{status.text}</span>}
        {status.kind === 'error' && <span className="status-error">{status.text}</span>}
      </div>
      <p className="small muted">
        The key stays in this browser's extension storage. It is not synced and is sent only to api.anthropic.com, from
        the extension's background script. Job sites can't read it.
      </p>

      <label className="checkbox">
        <input type="checkbox" checked={auto} onChange={(e) => void toggleAuto(e.target.checked)} />
        Analyse every job I open
      </label>
      <p className="small muted">
        Off: the side panel shows an "Analyse" button instead. Jobs analysed before are always shown from the cache, with
        no new API call.
      </p>

      <ProfileForm hasKey={Boolean(savedKey)} />

      <YourData />
    </main>
  );
}

/** What is stored about the user's job search, and a way to delete it. */
function YourData() {
  const [counts, setCounts] = useState<{ jobs: number; applied: number; analyses: number } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = async () => {
    const history = Object.values(await historyItem.getValue());
    setCounts({ jobs: history.length, applied: history.filter((r) => r.appliedAt !== null).length, analyses: await countCachedAnalyses() });
  };
  useEffect(() => {
    void load();
    return historyItem.watch(() => void load());
  }, []);

  // Through the background: it is the only writer of the history.
  const clear = async () => {
    await browser.runtime.sendMessage({ type: 'data:clear' } satisfies ClearDataMessage);
    setConfirming(false);
    await load();
  };

  return (
    <section>
      <h2>Your data</h2>
      <p className="small muted">
        {counts
          ? `${counts.jobs} jobs in your history (${counts.applied} marked as applied), ${counts.analyses} analyses cached.`
          : 'Loading…'}{' '}
        All of it stays in this browser. The history powers the "seen before" notices and the{' '}
        <button className="link" onClick={() => void openReport()}>
          market report
        </button>
        .
      </p>
      <div className="row">
        {confirming ? (
          <>
            <button className="primary" onClick={() => void clear()}>
              Yes, delete
            </button>
            <button onClick={() => setConfirming(false)}>Cancel</button>
            <span className="small muted">Your key, profile and settings stay.</span>
          </>
        ) : (
          <button disabled={!counts || counts.jobs + counts.analyses === 0} onClick={() => setConfirming(true)}>
            Delete history and cached analyses
          </button>
        )}
      </div>
    </section>
  );
}
