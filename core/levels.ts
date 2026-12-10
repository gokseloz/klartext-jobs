import type { z } from 'zod';
import type { LanguageLevel } from './schema';

export type Level = z.infer<typeof LanguageLevel>;

// Common ways to state a level, checked in order (longer phrases first:
// "limited working proficiency" before "working proficiency"). LinkedIn's
// five-step scale is the most common source of CV text.
const LEVEL_PHRASES: [RegExp, Level][] = [
  [/\b(native|mother tongue|muttersprach|bilingual)/i, 'native'],
  [/\b(full professional|fluent|fließend|fliessend|verhandlungssicher|business)/i, 'C1'],
  [/\b(sehr gut|advanced)/i, 'C1'],
  [/\b(limited working|intermediate|conversational|mittel)/i, 'B1'],
  [/\b(professional working|good|gut|fortgeschritten)/i, 'B2'],
  [/\b(elementary|basic|beginner|grundkenntnisse|grundlagen)/i, 'A2'],
];

/** The level a wording states and the words that state it: a CEFR code first, else the phrase table. */
export function statedLevel(text: string): { level: Level; phrase: string } | null {
  const cefr = /\b([ABC][12])\b/i.exec(text);
  if (cefr) return { level: cefr[1]!.toUpperCase() as Level, phrase: cefr[1]! };
  for (const [re, level] of LEVEL_PHRASES) {
    const match = re.exec(text);
    if (match) return { level, phrase: match[0] };
  }
  return null;
}

// A quote often names two languages: "Fließendes Englisch und gute Deutschkenntnisse".
// The German level is read from the clause that names German only.
const CLAUSE_BREAK = /[,;:.()]| [–-] | \/ | und | and | oder | or | sowie /i;
const GERMAN = /\bdeutsch(?!land)|\bgerman(?!y)/i;

/** The German level the first quote that states one states, read by code. */
export function germanLevelInQuotes(quotes: string[]): { level: Level; phrase: string } | null {
  for (const quote of quotes) {
    const clauses = quote.split(CLAUSE_BREAK);
    for (let i = 0; i < clauses.length; i++) {
      // "Sehr gute Deutsch- und Englischkenntnisse": the clause before a
      // trailing hyphen shares its adjective with the next one.
      const clause = clauses[i - 1]?.trimEnd().endsWith('-') ? `${clauses[i - 1]} ${clauses[i]}` : clauses[i]!;
      if (!GERMAN.test(clause)) continue;
      const stated = statedLevel(clause);
      if (stated) return stated;
    }
  }
  return null;
}
