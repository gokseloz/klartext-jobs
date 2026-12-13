# Klartext Jobs

German job ads, decoded. A Chrome extension for internationals job hunting in Germany.

**[Live demo](https://gokseloz.github.io/klartext-jobs/)**: the real side panel and market report over 16 made-up postings. No install, no API key.

![The demo: fit score, German requirement with quotes, a German posting with salary and Blue Card check, then the market report](docs/demo.gif)

## Why

Many job ads in Germany are written in English but need German, and they say so in one line near the end, if at all. Some are posted by recruitment agencies without saying it. Some pay too little for an EU Blue Card. After a few weeks of searching you no longer remember which company you already applied to.

Pasting an ad into a chatbot answers one ad, once. Klartext Jobs works on the job you open, remembers every job you opened, and adds them up:

- **Proof, not a summary.** Every fact comes with a quote from the ad, and code checks that the quote is really in the ad. A quote that isn't found is marked *unverified*.
- **A score you can check.** The fit score is plain code: the same job and profile always give the same number, and every point has a reason. The ad can't talk its way to a better score.
- **Memory.** "You applied to another job at this company", "posted again under a new ID", "reposted on LinkedIn".
- **Germany-specific checks.** German level in four classes, known recruitment agencies, the Blue Card salary thresholds, German job ad terms.
- **A market report** over your own search: how many jobs need German, the median salary, the skills you are asked for and don't list.

Bring your own Anthropic API key: an analysis costs about $0.0003 and takes about 2 s. There is no backend.

## What it does

<img src="docs/card.png" alt="Side panel for a German posting: fit score 70 with its reasons, German implicitly needed because the posting is in German, salary, Blue Card check, matched skills and German terms explained" width="300" align="right">

Open a job on LinkedIn, StepStone or XING and the side panel shows:

- **Fit score** from 0 to 100 against your profile, with every point explained: "−30 German C1 required, you have B1", "−19 Missing 5 of 9 must-haves: Java, Python, …". Skills you have are ticked on the card.
- **German requirement** in four classes, with the sentences that prove it: required (with level), nice to have, implicit (e.g. the ad is written in German) or not needed.
- **Facts**: seniority, workplace (on-site / hybrid / remote), location, contract type, salary, English, visa sponsorship, relocation.
- **Stack**, split into must-have and nice-to-have.
- **Recruitment agency or employer**: known agencies (Hays, Michael Page, Robert Half …) from a fixed list, others from the ad ("on behalf of our client", "für unseren Kunden"). The list wins over the model.
- **EU Blue Card check**: the stated salary against this year's thresholds (€50,700, or €45,934.20 for IT and other shortage jobs in 2026), computed in code from § 18g AufenthG and the pension contribution ceiling. Not legal advice.
- **German job ad terms** explained in English (m/w/d, befristet, Probezeit, verhandlungssicher …), from a fixed dictionary.

Every fact carries a quote from the ad. The quote is searched for in the ad text; if it is not found, the fact is marked **unverified**, and so is any score reason that rests on it.

## Your job history

The extension remembers the jobs you open, in the browser only, and tells you what you would otherwise forget:

- "You opened this job before (2 times), last on 3 Dec." and "You applied to this job on 5 Dec." (a **Mark as applied** button in the panel).
- "You applied to another job at Brightwave SE." and "You opened 2 other jobs at Brightwave SE.", with links. Company names are compared without legal forms and taglines ("Brightwave SE" = "Brightwave – Engineering for People" = "Brightwave").
- **Reposts**: LinkedIn's own "Reposted 2 weeks ago", and the same title at the same company under a new job ID ("Senior Engineer (m/w/d)" = "Senior Engineer (all genders)").
- **The same job on another site**: "You applied to this job on LinkedIn on 5 Dec." when you open it on StepStone, and the other way round. The market report counts it once.

Company, title and the posting age come from the job site's header, read by code ([`core/linkedin.ts`](core/linkedin.ts), [`core/stepstone.ts`](core/stepstone.ts), [`core/xing.ts`](core/xing.ts)), so the history works with auto-analysis off too. The rules are in [`core/history.ts`](core/history.ts). The settings page shows what is stored and deletes it in one click.

## Market report

<br clear="right">

![Market report: 16 jobs analysed, 44% need German, median salary €80k, 13% via agencies, then German, workplace and seniority breakdowns](docs/report.png)

The jobs you opened, added up: a full page opened from the panel's **Report** link ([`core/report.ts`](core/report.ts), [`components/MarketReport.tsx`](components/MarketReport.tsx)).

- How many jobs need German (required, implied, a plus, not needed) and which levels they ask for; remote / hybrid / on-site; seniority; who posts (employer or agency, with the agency names); visa and relocation support.
- Salary: how many jobs state one, the median per year once 3 do (below that, the figures themselves), and how many reach the Blue Card threshold for IT jobs.
- The most asked-for skills, and with a profile, the **must-haves you don't list** across all jobs, plus the median fit.
- A table of every job with links, best fit first: the numbers above, job by job.
- All time, last 30 or last 7 days.

No API call and no crawling: it reads the history and the cached analyses already in the browser. It describes your own search, not the whole market, so every number says how many jobs it rests on, and below 10 jobs the page says the shares still move a lot. The same title at the same company counts once (reposts, the same role in several cities).

## Profile and fit score

- **Profile**: paste your CV in the settings, or pick it as a PDF, and the model drafts a profile: skills, level, German and English, and your work history. You correct it in a plain form and add what a CV doesn't say: remote / hybrid / on-site, cities, minimum salary, contract types, visa sponsorship.
- **PDF CVs** are turned into text in the browser with [pdf.js](https://mozilla.github.io/pdf.js/) ([`core/pdf.ts`](core/pdf.ts)), and the text lands in the CV box: you see what will be sent, and it takes the same path as pasted text, masking included. Two-column CVs stay readable because the text keeps the PDF's drawing order (one column, then the next); sorting it by position would interleave the columns line by line. The coordinates only rebuild lines and paragraphs, so a title stays on one line with its right-aligned dates. pdf.js is loaded only when you pick a PDF. A scanned PDF has no text: paste it instead.
- The model only copies from the CV. Code computes the rest: **years of experience** from the role dates (overlaps once, internships and earlier careers left out), and **language levels** from the wording ("Limited working proficiency" → B1, "verhandlungssicher" → C1). LLMs are unreliable at date arithmetic and gave a different level for the same wording on different runs.
- **Fit score**: 100 minus fixed penalties ([`core/score.ts`](core/score.ts)), e.g. German two levels short −30, all must-haves missing −35 (proportional), on-site when you want remote −15, below your minimum salary −15. **Unknowns cost nothing**: a posting that hides the salary is not punished, the reason list says "Salary not stated".
- No LLM in the score: the same job and profile always give the same number, every point has a reason, and a posting can't talk its way to a better score. It is computed when the panel shows a job, not cached, so a changed profile re-scores every job without an API call.
- **Skill matching** ([`core/skills.ts`](core/skills.ts)) without an LLM: spellings ("Node.js" = "NodeJS"), short forms ("K8s"), a specific skill covering the general one ("AWS Lambda" covers "AWS"), generic words ignored ("LLM applications" = "LLM"), and a tool covering its kind ("PostgreSQL" covers "Relational databases").

## How it works

```
job site tab                background (service worker)                side panel
content script ──job text──▶ cache? ──no──▶ mask contacts ─▶ Claude Haiku ─▶ check quotes ─▶ storage ──▶ card
(reads, never clicks)                                         (structured output)  German rule, jargon
```

- `core/`: plain TypeScript, tested with Vitest. Site adapters (`linkedin.ts`, `stepstone.ts`, `xing.ts`: job ID, header, page text; `site-text.ts`: the shared text shape), schema (`schema.ts`), prompt (`prompt.ts`), masking (`mask.ts`), PDF to text (`pdf.ts`), quote check (`quotes.ts`), language detection (`language.ts`), jargon dictionary (`jargon.ts`), analysis pipeline (`analysis.ts`), profile from a CV (`profile.ts`), skill matching (`skills.ts`), fit score (`score.ts`), job history and notices (`history.ts`), market report (`report.ts`), agency list (`agencies.ts`), Blue Card thresholds (`bluecard.ts`), LLM provider (`llm/`, one `extract(prompt, schema)` call for jobs and CVs).
- `lib/`: extension storage, the analyzer (cache, one API call per job at a time) and the history writer (the background is the only writer, updates are queued).
- `components/`: the card, the fit score, the history notices and the market report. Pure React, no extension APIs: the [demo page](demo/) renders the same components.
- `demo/`: the static demo page (GitHub Pages). Saved analyses of synthetic postings ([`scripts/demo-data.ts`](scripts/demo-data.ts) takes them from an eval run), a made-up profile and history; the score, notices and report are computed in the page.
- `entrypoints/`: background, LinkedIn, StepStone and XING content scripts, side panel, settings page with the profile form.

The model only extracts. Everything that decides something is code: the quote check, the "posting is in German → German is implicitly needed" rule, the German level from the quoted wording ("sehr gute Deutschkenntnisse" = C1), the jargon list, the agency list, the Blue Card check, the history notices, the fit score.

Model: Claude Haiku 5.5 with thinking off and low effort, chosen by the [eval](eval/README.md): as accurate as more thinking, at ~$0.0003 and ~2 s per job. The fixed part of the prompt (~3.6K tokens) is cached.

## Privacy: what is sent

The full [privacy policy](https://gokseloz.github.io/klartext-jobs/privacy.html) is also linked from the Chrome Web Store listing.

- Only the text of the job you open, and only to `api.anthropic.com`, with your own API key.
- LinkedIn's widgets (hiring team names, Premium upsell) are removed first, and on StepStone only the employer's sections are read (not StepStone's own salary estimate or commute widget), on XING the posting and the employer's header facts (not XING's salary estimate); email addresses and phone numbers are replaced with `[email]` and `[phone]`. The side panel shows the exact text that was sent.
- Results are cached in the browser per job, prompt version and model, so a job you saw before costs nothing. Results of older prompt versions are deleted.
- The job history (job ID, title, company, dates, "applied") stays in `chrome.storage.local` and is never sent anywhere.
- Your CV is sent once when you click "Read my CV", with emails and phone numbers masked, and is not stored. Only the profile is kept, in `chrome.storage.local`. A PDF never leaves the browser: only the text read from it is sent, and you see it before you send it. Role dates such as "06/2023 - 05/2025" are not taken for phone numbers.
- The key is kept in `chrome.storage.local` (not synced). Only the background script reads it and calls the API; job sites can't access extension storage. The Anthropic SDK needs `dangerouslyAllowBrowser: true` for this: there is no backend, and the key is the user's own.

## Eval

The extraction is measured on [31 synthetic postings](eval/cases.ts), each testing one thing (an English ad that needs fluent German, salary formats, a header chip that contradicts the description, an agency post, a prompt injection …), and on real postings kept out of the repo. The grader is code, not an LLM. Latest full run ([report](eval/REPORT.md), prompt v4, 3 reps, before the XING case was added):

| Set | Fields correct | Stack | Quotes verified | Cost per analysis | Median time |
| --- | --- | --- | --- | --- | --- |
| Synthetic (30) | 100% | 100% | 100% | $0.00033 | 2.6 s |
| Real postings (1) | 100% | – | 100% | $0.00076 | 4.2 s |

The eval chose the settings (thinking off, low effort: as accurate as medium effort at half the cost and time), found a bug in the German rule with held-out cases, and drove each prompt change. [How it works and what it doesn't show](eval/README.md): the synthetic set is saturated, the expected values were written by Claude and checked against the text, and the real set is still small.

## Install

From the [Chrome Web Store](https://chromewebstore.google.com/detail/eloljhfpajjjmpfkfgipipnanjcbnpkm). Then open the extension's settings, add an [Anthropic API key](https://console.anthropic.com/settings/keys) and paste your CV (or pick the PDF) for the profile.

The store version can be one review behind `main`. To run `main`, build it and load it unpacked:

```bash
nvm use && npm install && npm run build
```

`chrome://extensions` → Developer mode → Load unpacked → `.output/chrome-mv3`.

Limits: LinkedIn, StepStone (stepstone.de) and XING (xing.com) only; the interface and the analysis are in English (quotes stay in the ad's language); the market report describes your own search, not the market.

## Development

```bash
nvm use          # Node 24
npm install
npm run dev      # builds to .output/chrome-mv3-dev and watches
npm test
```

Load `.output/chrome-mv3-dev` in `chrome://extensions` (Developer mode → Load unpacked), then add an API key in the extension's settings.

- `npm run build:test`: production build with a fourth version part that changes every minute. Chrome keeps running the cached service worker of an unpacked extension that is loaded again with the same version.
- `ANTHROPIC_API_KEY=… npx tsx scripts/analyze.ts posting.txt`: run the analysis on a text file from the command line.
- `ANTHROPIC_API_KEY=… npx tsx scripts/profile.ts cv.txt`: draft a profile from a CV text file or PDF; prints the roles behind the computed years. `npx tsx scripts/profile.ts cv.pdf --text` prints the text the extension reads from a PDF, without an API call.
- `npm run eval`: field-by-field accuracy on 31 synthetic postings, see [eval/README.md](eval/README.md) and the latest [report](eval/REPORT.md).
- `npm run demo`: the demo page with hot reload; `npm run demo:build` builds it to `demo/dist`. `npm run demo:data -- eval/runs/<run>` refreshes its data from an eval run.

## License

[MIT](LICENSE)
