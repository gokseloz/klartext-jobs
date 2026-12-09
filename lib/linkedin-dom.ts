// Headings LinkedIn puts above the job description. Only the English UI for now.
const DESCRIPTION_HEADINGS = new Set(['About the job']);
// The description block is the first ancestor of the heading with real content.
const MIN_DESCRIPTION_CHARS = 300;
// Top card (company, title, location, salary, chips) plus LinkedIn's own upsell
// text is ~1.5K characters. Much more means the common ancestor also spans the
// result list, i.e. the pane still shows the previous job.
const MAX_TOP_CARD_CHARS = 5_000;
const MAX_TEXT_CHARS = 20_000;

/**
 * Text of the job detail pane LinkedIn shows for `jobId`: the top card (company,
 * title, location, salary, workplace type) followed by the description.
 * Returns null while the pane is loading or still shows another job.
 *
 * LinkedIn's class names are generated and change often, so this anchors on two
 * things the user also sees: the "About the job" heading, and the job title link
 * to /jobs/view/<jobId>. The link also proves the pane already shows this job.
 */
export function readJobText(doc: Document, jobId: string): string | null {
  const description = findDescription(doc);
  const titleLink = findJobLink(doc, jobId);
  if (!description || !titleLink) return null;

  const pane = commonAncestor(titleLink, description);
  if (!pane) return null;

  const paneText = pane.innerText;
  const descriptionText = description.innerText;
  const descriptionStart = paneText.indexOf(descriptionText);
  if (descriptionStart === -1 || descriptionStart > MAX_TOP_CARD_CHARS) return null;

  return tidy(paneText.slice(0, descriptionStart + descriptionText.length));
}

function findDescription(doc: Document): HTMLElement | null {
  const heading = [...doc.querySelectorAll<HTMLElement>('h1, h2, h3')].find((el) =>
    DESCRIPTION_HEADINGS.has(el.textContent?.trim() ?? ''),
  );
  let el = heading ?? null;
  while (el && el.innerText.length < MIN_DESCRIPTION_CHARS) el = el.parentElement;
  return el;
}

function findJobLink(doc: Document, jobId: string): HTMLElement | null {
  // Exact ID match: /jobs/view/123 must not match /jobs/view/1234.
  const pattern = new RegExp(`/jobs/view/(?:[^/?#]*-)?${jobId}(?:[/?#]|$)`);
  return (
    [...doc.querySelectorAll<HTMLAnchorElement>('main a[href*="/jobs/view/"]')].find((a) =>
      pattern.test(a.getAttribute('href') ?? ''),
    ) ?? null
  );
}

function commonAncestor(a: HTMLElement, b: HTMLElement): HTMLElement | null {
  for (let el: HTMLElement | null = a; el; el = el.parentElement) {
    if (el.contains(b)) return el;
  }
  return null;
}

/** Trim lines, drop LinkedIn's expand/collapse buttons, collapse blank runs. */
function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => !/^(… ?more|show more|show less)$/i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}
