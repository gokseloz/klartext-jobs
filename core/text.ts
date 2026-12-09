/** Lowercase without umlauts or accents: "München" → "munchen", "Straße" → "strasse". */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

/** Folded words, without punctuation: "Hays AG (Talent)" → ["hays", "ag", "talent"]. */
export const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
