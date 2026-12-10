import { describe, expect, it } from 'vitest';
import { germanLevelInQuotes } from './levels';

describe('germanLevelInQuotes', () => {
  it.each([
    ['Sehr gute Deutsch- und Englischkenntnisse in Wort und Schrift', 'C1'],
    ['Gute Englisch- und Deutschkenntnisse', 'B2'],
    ['Fließendes Englisch und gute Deutschkenntnisse', 'B2'],
    ['Fluent English, German at B1 level or higher', 'B1'],
    ['Deutsch auf Muttersprachniveau', 'native'],
    ['Verhandlungssicheres Deutsch', 'C1'],
    ['German B2, English C1', 'B2'],
    ['Grundkenntnisse in Deutsch', 'A2'],
  ])('%s → %s', (quote, level) => {
    expect(germanLevelInQuotes([quote])?.level).toBe(level);
  });

  it.each([
    'Deutschkenntnisse von Vorteil',
    'Fluent English; you will work with teams across Germany',
    'Sehr gute Kenntnisse in Java, Arbeitsort Deutschland',
  ])('%s → no level', (quote) => {
    expect(germanLevelInQuotes([quote])).toBeNull();
  });

  it('takes the first quote that states a level', () => {
    expect(germanLevelInQuotes(['Deutsch ist Teamsprache', 'Gute Deutschkenntnisse (mind. B2)'])?.level).toBe('B2');
  });
});
