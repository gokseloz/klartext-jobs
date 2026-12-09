import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import type { LlmProvider } from './llm/provider';
import { pageText, pdfErrorMessage, pdfText, type PdfTextItem } from './pdf';
import { profileFromCv } from './profile';

/** A text run at (x, y), in the order given, like pdf.js returns them. */
const run = (str: string, x: number, y: number, { size = 10, eol = false } = {}): PdfTextItem => ({
  str,
  transform: [size, 0, 0, size, x, y],
  width: str.length * size * 0.5,
  height: size,
  hasEOL: eol,
});
const eol = (x: number, y: number): PdfTextItem => ({ str: '', transform: [1, 0, 0, 1, x, y], width: 0, height: 0, hasEOL: true });

describe('pageText', () => {
  it('keeps the drawing order, so a two-column page stays one column after the other', () => {
    const text = pageText([
      run('Skills', 20, 700, { size: 12 }),
      eol(20, 680),
      run('TypeScript, React', 20, 680),
      eol(200, 700),
      run('Experience', 200, 700, { size: 12 }),
      eol(200, 680),
      run('Senior Developer', 200, 680),
    ]);
    expect(text).toBe('Skills\nTypeScript, React\n\nExperience\nSenior Developer');
  });

  it('joins runs on one line with a space only where there is a gap', () => {
    const text = pageText([
      run('Senior Developer', 200, 600), // ends at x = 280
      run('06/2023 - Present', 450, 600.4), // right-aligned, a hair off the baseline
      eol(200, 586),
      run('Pro', 200, 586), // ends at x = 215
      run('fi', 215, 586), // ligatures are runs of their own
      run('le', 225, 586),
    ]);
    expect(text).toBe('Senior Developer 06/2023 - Present\nProfile');
  });

  it('uses blank runs as spaces and line spacing for paragraphs', () => {
    const text = pageText([
      run('Frontend:', 20, 500, { size: 8 }),
      { ...run(' ', 56, 500, { size: 8 }), height: 0 },
      run('React,', 57, 500, { size: 8, eol: true }),
      run('Next.js', 20, 489, { size: 8 }), // 11 pt lower: wrapped line
      eol(20, 460),
      run('Languages', 20, 460, { size: 8 }), // 29 pt lower: new block
    ]);
    expect(text).toBe('Frontend: React,\nNext.js\n\nLanguages');
  });

  it('gives an empty string for a page without text, e.g. a scan', () => {
    expect(pageText([])).toBe('');
    expect(pageText([eol(0, 0)])).toBe('');
  });
});

// A made-up CV, printed to PDF by Chrome (see cv-two-column.html): the
// sidebar with contacts, skills and languages is the left column.
const fixture = () => new Uint8Array(readFileSync(new URL('./testdata/cv-two-column.pdf', import.meta.url)));
const readFixture = async (maxPages?: number) => {
  const task = getDocument({ data: fixture(), verbosity: 0 });
  try {
    return await pdfText(await task.promise, maxPages);
  } finally {
    await task.destroy();
  }
};

describe('pdfText on a two-column CV', () => {
  it('reads each column in order and keeps each role on one line with its dates', async () => {
    const { text, pages, pagesRead } = await readFixture();
    expect({ pages, pagesRead }).toEqual({ pages: 1, pagesRead: 1 });
    expect(text).toContain('Frontend: TypeScript, React,\nNext.js, Tailwind CSS');
    expect(text).toContain('English – Fluent\nGerman – B2');
    expect(text).toContain('Senior Software Engineer, Brightwave GmbH 06/2023 - Present');
    expect(text).toContain('Software Engineer, Acme Sensors 01/2020 - 05/2023');
    expect(text).toContain('Working Student, Brightfield Labs 10/2018 - 12/2019');
    // The whole sidebar comes before the main column.
    const order = ['Contact', 'Skills', 'Languages', 'Alex Example', 'Profile', 'Experience', 'Education'].map((s) => text.indexOf(s));
    expect(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1]!))).toBe(true);
  });

  it('stops after the page limit', async () => {
    expect(await readFixture(0)).toEqual({ text: '', pages: 1, pagesRead: 0 });
  });

  it('goes through the same masking as pasted text, and keeps the role dates', async () => {
    const extract = vi.fn(async () => ({ output: { skills: [], seniority: 'senior', roles: [], german: { asWritten: null, level: null }, english: { asWritten: null, level: null }, location: null }, usage: { inputTokens: 0, outputTokens: 0 } }));
    const { text } = await readFixture();
    await profileFromCv(text, { model: 'fake', extract } as unknown as LlmProvider);

    const [{ user }] = extract.mock.calls[0]! as unknown as [{ user: string }];
    expect(user).toContain('Contact\n[email]\n[phone]\nNuremberg, Germany');
    expect(user).not.toMatch(/example@example\.com|23456789/);
    expect(user).toContain('06/2023 - Present');
    expect(user).toContain('01/2020 - 05/2023');
  });
});

describe('pdfErrorMessage', () => {
  const error = (name: string, message = 'x') => Object.assign(new Error(message), { name });
  it.each([
    [error('PasswordException'), /password protected/],
    [error('InvalidPDFException'), /not a PDF that can be read/],
    [error('Error', 'boom'), /Could not read this PDF \(boom\)/],
    ['boom', /Could not read this PDF \(boom\)/],
  ])('%s', (input, expected) => {
    expect(pdfErrorMessage(input)).toMatch(expected);
  });

  it('names the real pdf.js errors that way', async () => {
    const notPdf = new TextEncoder().encode('just text, not a PDF');
    await expect(getDocument({ data: notPdf, verbosity: 0 }).promise).rejects.toMatchObject({ name: 'InvalidPDFException' });
  });
});
