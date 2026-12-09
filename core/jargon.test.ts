import { describe, expect, it } from 'vitest';
import { JARGON, findJargon } from './jargon';

const terms = (text: string) => findJargon(text).map((hit) => hit.term);

describe('findJargon', () => {
  it('finds terms in the order they appear, each once', () => {
    expect(terms('Entwickler (m/w/d) in Vollzeit, unbefristet. Probezeit 6 Monate. Vollzeit!')).toEqual([
      'm/w/d',
      'Vollzeit',
      'unbefristet',
      'Probezeit',
    ]);
  });

  it('returns the text as written in the posting', () => {
    expect(findJargon('Developer (w/m/d)')[0]).toMatchObject({ term: 'm/w/d', match: '(w/m/d)' });
  });

  it('does not read "unbefristet" as "befristet"', () => {
    expect(terms('ein unbefristeter Vertrag')).toEqual(['unbefristet']);
    expect(terms('zunächst befristet auf 2 Jahre')).toEqual(['befristet']);
  });

  it('respects word edges around umlauts', () => {
    expect(terms('Überstunden werden ausgeglichen')).toEqual(['Überstunden']);
    expect(terms('Rücküberstundenabbau')).toEqual([]);
  });

  it.each([
    ['verhandlungssichere Deutschkenntnisse', 'verhandlungssicher'],
    ['Deutsch auf Muttersprachniveau', 'Muttersprache'],
    ['Wir sind tarifgebunden (IG Metall)', 'Tarifvertrag'],
    ['Sicherheitsüberprüfung nach Ü2', 'Sicherheitsüberprüfung'],
    ['ein 13. Monatsgehalt', '13. Monatsgehalt'],
    ['Zuschuss zum Deutschland-Ticket', 'Deutschlandticket'],
    ['Wir sind ein Personaldienstleister', 'Personaldienstleister'],
    ['mobiles Arbeiten an 3 Tagen', 'Homeoffice / mobiles Arbeiten'],
  ])('%s → %s', (text, term) => {
    expect(terms(text)).toContain(term);
  });

  it('finds nothing in a plain English posting', () => {
    expect(terms('We build software in a small team. TypeScript, React and AWS.')).toEqual([]);
  });

  it('has a unique term and a meaning for every entry', () => {
    expect(new Set(JARGON.map((e) => e.term)).size).toBe(JARGON.length);
    for (const entry of JARGON) expect(entry.meaning.length).toBeGreaterThan(5);
  });
});
