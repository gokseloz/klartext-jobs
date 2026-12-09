import { describe, expect, it } from 'vitest';
import { isQuoteInSource, normalize, quoteChecker } from './quotes';

const source = `Senior Developer (m/w/d)
Wir bieten:
  •  Fließende   Deutschkenntnisse – mindestens C1
„Remote“ innerhalb Deutschlands möglich.
Gehalt: 65.000 – 85.000 €`;

describe('quoteChecker', () => {
  const found = quoteChecker(source);

  it('finds an exact quote', () => {
    expect(found('Remote“ innerhalb Deutschlands möglich.')).toBe(true);
  });

  it('ignores whitespace, case and dash or quote style', () => {
    expect(found('fließende deutschkenntnisse - mindestens C1')).toBe(true);
    expect(found('"Remote" innerhalb Deutschlands')).toBe(true);
    expect(found('Gehalt: 65.000 - 85.000 €')).toBe(true);
  });

  it('accepts a quote shortened with an ellipsis if the parts appear in order', () => {
    expect(found('Fließende Deutschkenntnisse … Deutschlands möglich')).toBe(true);
    expect(found('Deutschlands möglich ... Fließende Deutschkenntnisse')).toBe(false);
  });

  it('rejects text that is not in the posting', () => {
    expect(found('Englisch ist ausreichend')).toBe(false);
    expect(found('Fluent German, at least C1')).toBe(false); // a translation
  });

  it('rejects null, empty and tiny quotes', () => {
    expect(found(null)).toBe(false);
    expect(found('')).toBe(false);
    expect(found('C1')).toBe(false);
    expect(found('...')).toBe(false);
  });
});

describe('normalize', () => {
  it('collapses whitespace including non-breaking spaces', () => {
    expect(normalize('a  \n\t b')).toBe('a b');
  });

  it('treats composed and decomposed umlauts the same', () => {
    const composed = '\u00DCberstunden';
    const decomposed = 'U\u0308berstunden';
    expect(isQuoteInSource(decomposed, normalize(composed))).toBe(true);
    expect(isQuoteInSource(composed, normalize(decomposed))).toBe(true);
  });
});
