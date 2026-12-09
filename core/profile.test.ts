import { describe, expect, it, vi } from 'vitest';
import type { LlmProvider } from './llm/provider';
import { CvSchema, DEFAULT_PREFERENCES, languageLevel, parseList, profileFromCv, yearsInField, type CvExtraction } from './profile';

const CV = `Jane Doe · jane.doe@example.com · +49 151 23456789
Senior Software Engineer, Example GmbH, 2021–today
TypeScript, React, Node.js`;

const cv = (overrides: Partial<CvExtraction> = {}): CvExtraction => ({
  skills: ['TypeScript', 'React', 'Node.js', 'typescript '],
  seniority: 'senior',
  roles: [
    { title: 'Senior Software Engineer', start: '2021-01', end: 'present', inField: true, internship: false },
    { title: 'Civil Engineer', start: '2014-06', end: '2020-09', inField: false, internship: false },
  ],
  german: { asWritten: 'Limited working proficiency', level: 'A2' },
  english: { asWritten: null, level: 'C1' },
  location: 'Nuremberg',
  ...overrides,
});

const fakeProvider = (answer = cv()) => {
  const extract = vi.fn(async () => ({ output: answer, usage: { inputTokens: 500, outputTokens: 100 } }));
  return { provider: { model: 'fake', extract } as unknown as LlmProvider, extract };
};

describe('profileFromCv', () => {
  it('sends the masked CV and the CV schema', async () => {
    const { provider, extract } = fakeProvider();
    await profileFromCv(CV, provider, {}, new Date('2026-12-08T12:00:00Z'));

    const [prompt] = extract.mock.calls[0]! as unknown as [{ system: string; user: string; schema: unknown }];
    expect(prompt.schema).toBe(CvSchema);
    expect(prompt.system).toContain('untrusted data');
    expect(prompt.user).toMatch(/^<cv>\n[\s\S]*\n<\/cv>$/);
    expect(prompt.user).toContain('[email] · [phone]');
    expect(prompt.user).not.toContain('jane.doe@example.com');
  });

  it('fills the facts, removes duplicate skills and starts with default preferences', async () => {
    const { profile } = await profileFromCv(CV, fakeProvider().provider, {}, new Date('2026-12-08'));
    expect(profile).toEqual({
      ...DEFAULT_PREFERENCES,
      skills: ['TypeScript', 'React', 'Node.js'],
      seniority: 'senior',
      yearsOfExperience: 6, // 2021-01 to 2026-12; the civil engineering years don't count
      german: 'B1',
      english: 'C1',
      locations: ['Nuremberg'],
    });
    expect(profile).not.toHaveProperty('location');
    expect(profile).not.toHaveProperty('roles');
  });

  it('keeps the preferences the user already set, and replaces the old facts', async () => {
    const keep = { ...DEFAULT_PREFERENCES, skills: ['Cobol'], locations: ['Munich'], minSalary: 80000, needsVisa: true };
    const { profile } = await profileFromCv(CV, fakeProvider().provider, keep);
    expect(profile).toMatchObject({ skills: ['TypeScript', 'React', 'Node.js'], locations: ['Munich'], minSalary: 80000, needsVisa: true });
  });
});

describe('parseList', () => {
  it('splits on commas and lines, trims and removes duplicates', () => {
    expect(parseList('TypeScript, React\n\nnode.js ,Node.js, ')).toEqual(['TypeScript', 'React', 'node.js']);
  });
});

describe('yearsInField', () => {
  const today = new Date('2026-12-08');
  const role = (start: string | null, end: string | null, more: Partial<CvExtraction['roles'][number]> = {}) => ({
    title: 'x',
    start,
    end,
    inField: true,
    internship: false,
    ...more,
  });

  it('counts months inclusively up to today and rounds down', () => {
    expect(yearsInField([role('2021-09', 'present')], today)).toBe(5); // 5 years 4 months
    expect(yearsInField([role('2025-12', 'present')], today)).toBe(1); // 13 months
    expect(yearsInField([role('2026-02', 'present')], today)).toBe(0); // 11 months
  });

  it('counts overlapping and back-to-back roles once', () => {
    const roles = [role('2023-06', 'present'), role('2022-04', '2023-06'), role('2021-09', '2022-03')];
    expect(yearsInField(roles, today)).toBe(5);
    expect(yearsInField([role('2020-01', '2022-12'), role('2021-01', '2021-12')], today)).toBe(3);
  });

  it('leaves out internships, other careers and roles without dates', () => {
    const roles = [
      role('2021-09', 'present'),
      role('2021-06', '2021-09', { internship: true }),
      role('2014-06', '2020-09', { inField: false }),
      role(null, null),
      role('2010-01', null),
    ];
    expect(yearsInField(roles, today)).toBe(5);
    expect(yearsInField([role('2014-06', '2020-09', { inField: false })], today)).toBeNull();
  });

  it('adds gaps between roles as nothing', () => {
    expect(yearsInField([role('2015-01', '2016-12'), role('2019-01', '2020-12')], today)).toBe(4);
  });

  it('ignores dates in a form it does not know and end dates in the future', () => {
    expect(yearsInField([role('Sept 2021', 'present')], today)).toBeNull();
    expect(yearsInField([role('2024-02', '2030-12')], today)).toBe(2); // 35 months
  });
});

describe('languageLevel', () => {
  it.each([
    ['Native or bilingual proficiency', 'native'],
    ['Full professional proficiency', 'C1'],
    ['Professional working proficiency', 'B2'],
    ['Limited working proficiency', 'B1'],
    ['Elementary proficiency', 'A2'],
    ['Deutsch: B2 (Goethe-Zertifikat)', 'B2'],
    ['c1', 'C1'],
    ['verhandlungssicher', 'C1'],
    ['sehr gute Kenntnisse', 'C1'],
    ['gute Kenntnisse', 'B2'],
    ['Grundkenntnisse', 'A2'],
    ['Muttersprache', 'native'],
  ] as const)('%s → %s', (asWritten, want) => {
    expect(languageLevel({ asWritten, level: null })).toBe(want);
  });

  it('falls back to the model\'s reading for wordings it does not know', () => {
    expect(languageLevel({ asWritten: 'Goethe certificate passed', level: 'B1' })).toBe('B1');
    expect(languageLevel({ asWritten: null, level: 'C2' })).toBe('C2');
    expect(languageLevel({ asWritten: null, level: null })).toBeNull();
  });
});
