// Which language a posting is written in, from common function words. No LLM:
// this feeds the "implicit German" rule, which must not depend on the model.

export type PostingLanguage = 'de' | 'en' | 'other';

const GERMAN = new Set(
  'und der die das mit für wir sie ist ein eine bei auf zu von im den des dich dir uns unser unsere oder auch als nicht sind wird werden ihre deine'.split(' '),
);
const ENGLISH = new Set(
  'and the with for we you are is a an at on to of in our your or also as not be will this that they'.split(' '),
);
// Short texts (only a header) don't say much.
const MIN_WORDS = 40;
// One language needs clearly more hits than the other.
const RATIO = 2;

export function detectLanguage(text: string): PostingLanguage {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < MIN_WORDS) return 'other';

  let de = 0;
  let en = 0;
  for (const word of words) {
    if (GERMAN.has(word)) de++;
    if (ENGLISH.has(word)) en++;
  }
  if (de > en * RATIO) return 'de';
  if (en > de * RATIO) return 'en';
  return 'other';
}
