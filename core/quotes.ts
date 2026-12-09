// Checks that a quote the LLM returned really appears in the posting. A quote
// that can't be found is shown as "unverified" instead of being trusted.

/**
 * Lowercase, one space for any whitespace run, and one form for characters that
 * models and websites write in several ways (curly quotes, dashes, nbsp).
 */
export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Models sometimes shorten a quote with "..." even when told not to. Each part
// must then be found, in order.
const ELLIPSIS = /\s*(?:\.{3}|…)\s*/;
const MIN_QUOTE_CHARS = 3;

/** True if `quote` appears in `source` after normalization. */
export function isQuoteInSource(quote: string, normalizedSource: string): boolean {
  const parts = normalize(quote)
    .split(ELLIPSIS)
    .map((part) => part.replace(/^["']|["']$/g, '').trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.join('').length < MIN_QUOTE_CHARS) return false;

  let from = 0;
  for (const part of parts) {
    const at = normalizedSource.indexOf(part, from);
    if (at === -1) return false;
    from = at + part.length;
  }
  return true;
}

/** Returns a checker bound to one source text, so it is normalized only once. */
export function quoteChecker(source: string) {
  const normalizedSource = normalize(source);
  return (quote: string | null): boolean => quote !== null && isQuoteInSource(quote, normalizedSource);
}
