import { useEffect, useRef, useState } from 'react';
import { browser } from '#imports';
import { pdfErrorMessage } from '@/core/pdf';
import { DEFAULT_PREFERENCES, LEVELS, parseList, type ContractType, type Level, type Profile, type Workplace } from '@/core/profile';
import type { ProfileFromCvMessage, ProfileFromCvResult } from '@/core/types';
import { profileSetting } from '@/lib/settings';

type Status = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok'; text: string } | { kind: 'error'; text: string };

const EMPTY: Profile = {
  ...DEFAULT_PREFERENCES,
  skills: [],
  seniority: 'unspecified',
  yearsOfExperience: null,
  german: null,
  english: null,
};

const SENIORITY = [
  ['unspecified', 'Not set'],
  ['intern', 'Intern'],
  ['junior', 'Junior'],
  ['mid', 'Mid-level'],
  ['senior', 'Senior'],
  ['lead', 'Lead'],
  ['principal', 'Principal'],
] as const;
const WORKPLACES: [Workplace, string][] = [
  ['remote', 'Remote'],
  ['hybrid', 'Hybrid'],
  ['onsite', 'On-site'],
];
const CONTRACTS: [ContractType, string][] = [
  ['permanent', 'Permanent'],
  ['fixed_term', 'Fixed-term'],
  ['freelance', 'Freelance'],
  ['working_student', 'Working student'],
  ['internship', 'Internship'],
];

/**
 * The profile the fit score uses. "Read my CV" drafts the facts with the LLM;
 * everything is a plain form field the user can correct before saving.
 */
export function ProfileForm({ hasKey }: { hasKey: boolean }) {
  const [profile, setProfile] = useState<Profile>(EMPTY);
  // Lists are edited as text and parsed on save, so typing a comma works.
  const [skillsText, setSkillsText] = useState('');
  const [citiesText, setCitiesText] = useState('');
  const [saved, setSaved] = useState(false);
  const [cv, setCv] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [pdfStatus, setPdfStatus] = useState<Status>({ kind: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);

  const load = (p: Profile) => {
    setProfile(p);
    setSkillsText(p.skills.join(', '));
    setCitiesText(p.locations.join(', '));
  };

  useEffect(() => {
    void profileSetting.getValue().then((p) => {
      if (p) {
        load(p);
        setSaved(true);
      }
    });
  }, []);

  const set = <K extends keyof Profile>(key: K, value: Profile[K]) => setProfile((p) => ({ ...p, [key]: value }));
  const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));
  const current = (): Profile => ({ ...profile, skills: parseList(skillsText), locations: parseList(citiesText) });

  const readCv = async () => {
    setStatus({ kind: 'busy' });
    const result: ProfileFromCvResult = await browser.runtime.sendMessage({
      type: 'profile:fromCv',
      cv,
      keep: current(),
    } satisfies ProfileFromCvMessage);
    if (!result.ok) return setStatus({ kind: 'error', text: result.message });
    load(result.profile);
    setCv('');
    setPdfStatus({ kind: 'idle' });
    setStatus({ kind: 'ok', text: 'Draft filled in from your CV. Check it, then save.' });
  };

  // The PDF becomes text in this page and lands in the CV box, so the user sees
  // what will be sent; "Read my CV" then works exactly as for pasted text.
  const readPdfFile = async (file: File) => {
    setPdfStatus({ kind: 'busy' });
    try {
      const { readPdf } = await import('@/lib/pdf');
      const { text, pages, pagesRead } = await readPdf(file);
      if (!text) {
        return setPdfStatus({ kind: 'error', text: 'No text found in this PDF. If it is a scan, paste the text instead.' });
      }
      setCv(text);
      const read = pagesRead < pages ? `The first ${pagesRead} of ${pages} pages` : pages === 1 ? '1 page' : `${pages} pages`;
      setPdfStatus({ kind: 'ok', text: `${read} of ${file.name} read. Check the text, then read your CV.` });
    } catch (error) {
      setPdfStatus({ kind: 'error', text: pdfErrorMessage(error) });
    }
  };

  // Dropping a file on the page would open it in the tab instead.
  const dropPdf = (e: React.DragEvent) => {
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) void readPdfFile(file);
    else setPdfStatus({ kind: 'error', text: 'Only PDF files can be read. Paste other formats as text.' });
  };

  const save = async () => {
    const p = current();
    await profileSetting.setValue(p);
    load(p);
    setSaved(true);
    setStatus({ kind: 'ok', text: 'Profile saved. Every job is scored with it now.' });
  };

  const remove = async () => {
    await profileSetting.removeValue();
    load(EMPTY);
    setSaved(false);
    setStatus({ kind: 'ok', text: 'Profile deleted.' });
  };

  return (
    <section className="profile">
      <h2>Your profile</h2>
      <p className="small muted">
        Used for the fit score of each job. The score is computed in the browser from this profile; changing it never
        calls the API.
      </p>

      <label htmlFor="cv">Your CV (optional)</label>
      <div className="row">
        <button disabled={pdfStatus.kind === 'busy'} onClick={() => fileInput.current?.click()}>
          {pdfStatus.kind === 'busy' ? 'Reading the PDF…' : 'Choose a PDF…'}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="CV as PDF"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // so the same file can be picked again
            if (file) void readPdfFile(file);
          }}
        />
        {pdfStatus.kind === 'ok' && <span className="small status-ok">{pdfStatus.text}</span>}
        {pdfStatus.kind === 'error' && <span className="small status-error">{pdfStatus.text}</span>}
        {pdfStatus.kind === 'idle' && <span className="small muted">or paste the text below.</span>}
      </div>
      <textarea
        id="cv"
        rows={cv.length > 500 ? 14 : 6}
        value={cv}
        onChange={(e) => setCv(e.target.value)}
        onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
        onDrop={dropPdf}
        placeholder="Plain text of your CV or LinkedIn profile"
      />
      <div className="row">
        <button
          className="primary"
          disabled={!cv.trim() || !hasKey || status.kind === 'busy'}
          onClick={() => void readCv()}
        >
          {status.kind === 'busy' ? 'Reading…' : 'Read my CV'}
        </button>
        {!hasKey && <span className="small muted">Needs an API key.</span>}
      </div>
      <p className="small muted">
        A PDF is turned into text here in the browser; the file itself goes nowhere. The text is sent once to
        api.anthropic.com, with emails and phone numbers masked, and is not stored. Only the profile below is kept, in
        this browser. About $0.0005.
      </p>

      <label htmlFor="skills">Skills</label>
      <textarea id="skills" rows={3} value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="TypeScript, React, AWS Lambda, …" />
      <p className="small muted">Comma separated. A specific skill counts for the general one: "AWS Lambda" covers "AWS".</p>

      <div className="grid">
        <Field label="Level">
          <select value={profile.seniority} onChange={(e) => set('seniority', e.target.value as Profile['seniority'])}>
            {SENIORITY.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Years of experience">
          <input
            type="number"
            min={0}
            value={profile.yearsOfExperience ?? ''}
            onChange={(e) => set('yearsOfExperience', e.target.value === '' ? null : Number(e.target.value))}
          />
        </Field>
        <Field label="German">
          <LevelSelect value={profile.german} onChange={(v) => set('german', v)} />
        </Field>
        <Field label="English">
          <LevelSelect value={profile.english} onChange={(v) => set('english', v)} />
        </Field>
      </div>

      <h3>Workplace</h3>
      <div className="checks">
        {WORKPLACES.map(([value, text]) => (
          <label key={value} className="checkbox">
            <input
              type="checkbox"
              checked={profile.workplaces.includes(value)}
              onChange={(e) => set('workplaces', toggle(profile.workplaces, value, e.target.checked))}
            />
            {text}
          </label>
        ))}
      </div>

      <label htmlFor="cities">Cities for office days</label>
      <input id="cities" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} placeholder="Nuremberg, Munich" />
      <p className="small muted">Comma separated. German or English names. Empty: any city. Remote jobs skip this.</p>

      <div className="grid">
        <Field label="Minimum salary (€ gross / year)">
          <input
            type="number"
            min={0}
            step={1000}
            value={profile.minSalary ?? ''}
            onChange={(e) => set('minSalary', e.target.value === '' ? null : Number(e.target.value))}
          />
        </Field>
      </div>

      <h3>Contract</h3>
      <div className="checks">
        {CONTRACTS.map(([value, text]) => (
          <label key={value} className="checkbox">
            <input
              type="checkbox"
              checked={profile.contracts.includes(value)}
              onChange={(e) => set('contracts', toggle(profile.contracts, value, e.target.checked))}
            />
            {text}
          </label>
        ))}
      </div>

      <label className="checkbox">
        <input type="checkbox" checked={profile.needsVisa} onChange={(e) => set('needsVisa', e.target.checked)} />I need visa
        sponsorship
      </label>

      <div className="row">
        <button className="primary" disabled={status.kind === 'busy'} onClick={() => void save()}>
          Save profile
        </button>
        {saved && <button onClick={() => void remove()}>Delete profile</button>}
        {status.kind === 'ok' && <span className="status-ok">{status.text}</span>}
        {status.kind === 'error' && <span className="status-error">{status.text}</span>}
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function LevelSelect({ value, onChange }: { value: Level | null; onChange: (value: Level | null) => void }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : (e.target.value as Level))}>
      <option value="">None</option>
      {LEVELS.map((level) => (
        <option key={level} value={level}>
          {level === 'native' ? 'Native' : level}
        </option>
      ))}
    </select>
  );
}
