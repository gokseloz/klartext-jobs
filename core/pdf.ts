import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';

// Text of a PDF CV. pdf.js runs in the browser (the settings page), so the PDF
// itself never leaves it: the text goes into the CV box and from there through
// the same path as pasted text, masking included.
//
// Reading order: pdf.js returns text runs in the order the PDF draws them.
// CV builders, Word and Chrome's "Save as PDF" draw one column, then the next,
// so that order already keeps a two-column CV readable. Sorting the runs by
// position would interleave the columns line by line. A column detector
// (XY-cut) was left out on purpose: on a one-column CV it splits a title from
// its right-aligned dates, and the role dates are what the years of
// experience come from. The coordinates are used only to rebuild lines and
// paragraphs.

/** The parts of a pdf.js text run the layout uses. */
export type PdfTextItem = Pick<TextItem, 'str' | 'transform' | 'width' | 'height' | 'hasEOL'>;

/** A CV longer than this is cut; the rest would only cost tokens. */
export const MAX_PAGES = 10;

/** Font size for runs without one. */
const DEFAULT_SIZE = 10;
/** Vertical move, in font sizes, below which two runs are on the same line. */
const SAME_LINE = 0.5;
/** Horizontal gap, in font sizes, that is a space between words. */
const WORD_GAP = 0.15;
/** Line spacing, in font sizes, from which a blank line separates blocks. */
const PARAGRAPH_GAP = 1.8;

/** The text of one page, in drawing order, with lines and paragraphs rebuilt. */
export function pageText(items: PdfTextItem[]): string {
  let text = '';
  let prev: { y: number; end: number; size: number } | null = null;
  let newline = false;
  let space = false;

  for (const item of items) {
    const x = item.transform[4] ?? 0;
    const y = item.transform[5] ?? 0;
    // Empty runs mark line ends; blank ones sit between words.
    if (!item.str.trim()) {
      if (item.hasEOL) newline = true;
      else space = true;
      continue;
    }
    if (prev) {
      const size = Math.max(prev.size, item.height) || DEFAULT_SIZE;
      const drop = prev.y - y; // > 0: the run is lower on the page
      if (newline || Math.abs(drop) >= size * SAME_LINE) {
        // A big gap, or a jump up to the top of the next column, starts a block.
        text += drop > size * PARAGRAPH_GAP || drop < 0 ? '\n\n' : '\n';
      } else if (space || x - prev.end > size * WORD_GAP) {
        text += ' ';
      }
    }
    text += item.str;
    prev = { y, end: x + item.width, size: item.height };
    newline = item.hasEOL;
    space = false;
  }
  return text.replace(/[ \t]+$/gm, '').replace(/ {2,}/g, ' ');
}

export type PdfText = {
  text: string;
  /** Pages in the PDF. */
  pages: number;
  /** Pages read, at most MAX_PAGES. */
  pagesRead: number;
};

/** The text of a PDF opened with pdf.js, page by page. */
export async function pdfText(doc: Pick<PDFDocumentProxy, 'numPages' | 'getPage'>, maxPages = MAX_PAGES): Promise<PdfText> {
  const pagesRead = Math.min(doc.numPages, maxPages);
  const pages: string[] = [];
  for (let n = 1; n <= pagesRead; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    pages.push(pageText(items.filter((item): item is TextItem => 'str' in item)));
    page.cleanup();
  }
  return { text: pages.filter(Boolean).join('\n\n').trim(), pages: doc.numPages, pagesRead };
}

/** What the settings page says when a PDF can't be read. */
export function pdfErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') return 'This PDF is password protected. Save a copy without the password, or paste the text.';
  if (name === 'InvalidPDFException') return 'This file is not a PDF that can be read. Paste the text instead.';
  return `Could not read this PDF (${error instanceof Error ? error.message : String(error)}). Paste the text instead.`;
}
