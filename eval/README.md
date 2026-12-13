# Eval

Measures how well the extraction works, field by field, and picks the model settings. The latest numbers are in [REPORT.md](REPORT.md) (prompt v4, the chosen setting only). The run that compared the three settings and chose one: [reports/2026-12-08-prompt-v2.md](reports/2026-12-08-prompt-v2.md).

```bash
npm run eval -- --variants oracle,null          # free: checks the cases and the grader
ANTHROPIC_API_KEY=… npm run eval                 # low, off, medium × 3 reps (~$0.15)
ANTHROPIC_API_KEY=… npm run eval -- --private --report   # also eval/private/, writes REPORT.md
```

## How it works

- **Cases** ([cases.ts](cases.ts)): 31 synthetic postings, each testing one thing: the four German classes, CEFR levels, salary formats (`65.000 – 80.000 €`, `€65-85k`, `up to 85K`, hourly, monthly, salary only in LinkedIn's header chip), remote/hybrid/on-site, a header chip that contradicts the description, agency and fixed-term postings, a posting with almost no information, seniority from the years asked for, a prompt injection, two in StepStone's format and one in XING's. Companies and people are made up.
- **Only unambiguous fields are graded.** If two careful readers could disagree on a field, it is left out of `expect`, so a miss is a real miss.
- **The runner** ([run.ts](run.ts)) calls `analyzeJob`, the same function the extension uses, so the German rule and the quote check are part of what is measured. It checks that the response came from the model asked for, has a per-case timeout, and keeps attempts that produced no answer (API error, timeout) out of the scores.
- **The grader** ([grade.ts](grade.ts)) is code, not an LLM: exact comparisons, skill names normalised (`Node.js` = `NodeJS`, but `Java` ≠ `JavaScript` and `C` ≠ `C++`).
- **Two free baselines check the eval itself:** `oracle` answers with the expected values and must score 100%; `null` answers "unknown" everywhere and scores 17%. Both also run as unit tests.
- **Real postings** stay in `eval/private/` (gitignored: copyright, LinkedIn's terms, personal data). A small Playwright step (outside this repo) saves the job open in a test browser from the extension's storage, with the model's answer as a *draft* expectation. Drafts are not scored, because grading the model against its own answer would only measure agreement with itself. A person checks each value, removes unclear ones, and sets `"draft": false`. Only numbers from the private set go into the report.

## Results and decisions (08.12.2026)

| Run | low | off | medium |
| --- | --- | --- | --- |
| Prompt v1, 22 cases | 97% | 99% | 98% |
| Prompt v1, 3 held-out cases | 89% | 94% | 89% |
| Prompt v2, all 25 cases | 99% | 100% | 100% |
| Prompt v2, real posting (1) | 96% | 100% | 100% |

`low` = effort low, adaptive thinking (the old default). `off` = effort low, thinking disabled. `medium` = effort medium, adaptive thinking. 3 reps each, field accuracy.

**What v1 got wrong, and the v2 prompt rules for it:**
- Header chip "On-site" with a description saying "remote or in our offices, as you like": every variant said hybrid. Rule: the description wins, and a fully remote option means `remote`.
- "Good English" listed under requirements came back as `nice_to_have`, and "our company language is English" as `none`. Rule: English named in the profile at any level, or as working language, is `required`.
- `low` read "our Cologne office" as a sign that German is needed. Rule: an office in Germany is not a sign.
- `€65-85k` came back without a period. Rule: amounts in thousands are yearly.

**Held-out cases.** Three cases were written after the v1 run and before v2 was tested, to see whether the new rules generalise instead of fitting the 22 cases. One of them found a bug in code, not in the prompt: a posting written in German that says "Deutschkenntnisse sind nicht erforderlich" was raised from `none` to `implicit` by the "posting is in German" rule. The rule now stays out when the model cites a verified sentence saying German is not needed.

**Settings:** thinking disabled, effort low. As accurate as `medium` within the noise, at the cost and speed of `low`: ~$0.0003 per analysis and 2 s median on the synthetic set, against ~$0.0005 and 4.4 s for `medium`. On the real posting `medium` used 3K output tokens and took 11 s; `off` took 3 s.

**Prompt caching:** the system prompt and the JSON schema (~3.6K tokens) are the same for every posting and are now cached. A cached prefix costs 0.1x, so an analysis dropped from ~$0.001 to ~$0.0003 when jobs are opened within 5 minutes of each other.

## Limits

- **The synthetic set is saturated.** All three variants score 99–100%, so it no longer separates them; it now works as a regression test. Harder or real cases are needed to measure further prompt changes.
- **Expected values were written by Claude**, the synthetic ones and the one real posting, then checked against the text, not by a second person.
- **The private set has one posting.** It grows as real jobs are opened and saved during the job search.
- Quote verification was 100% everywhere. The check works (unit tests), but these postings did not tempt the model to paraphrase.

## Prompt v3 (09.12.2026): hiring party

New field `hiringParty` (direct employer / recruitment agency / unspecified) for the agency check. In the extension a fixed list of known agencies overrides the model ([`core/agencies.ts`](../core/agencies.ts)); the eval grades the model alone. Graded on 8 cases: the existing agency case, a new English agency case whose agency is not on the list (`agency-our-client-en`), and six employers, including a digital agency that builds shops for clients and a Salesforce consultancy (both employers, not recruiters).

| Run (`off`, 3 reps) | Fields | hiringParty | Private set |
| --- | --- | --- | --- |
| Prompt v3, 26 cases | 99% | 96% (23/24) | 100% |

The one miss: the consultancy came back `unspecified` once, which shows nothing on the card. Cost of the run: ~$0.03. On a real LinkedIn posting from a recruiter ("I'm hiring … on behalf of an exciting AI start-up") the model said `recruitment_agency` with a verified quote.

## StepStone (10.12.2026)

The StepStone content script writes the page in the same shape as LinkedIn's top card: company, title, then StepStone's header facts in German ("Erlangen · Arbeitnehmerüberlassung · Homeoffice möglich, Vollzeit · 1 week ago"), then the employer's sections. StepStone's own salary estimate is left out: it is not from the employer. Two cases in this shape, prompt unchanged (v3): a staffing agency that only the header's contract type and "bei unserem Kunden" give away (`stepstone-agency-aue`), and an English remote ad under German header facts (`stepstone-en-remote`).

| Run (2 cases, 3 reps) | low | off | medium |
| --- | --- | --- | --- |
| Prompt v3, StepStone cases | 100% | 100% | 100% |

Cost: ~$0.01. On two real StepStone ads in the test browser the card was right, and the agency ad came back `recruitment_agency` with "Arbeitnehmerüberlassung" from the header as the verified quote.

## German level from the wording (10.12.2026)

On a real StepStone ad the model read "Sehr gute Deutsch- und Englischkenntnisse" as `native`, though the prompt says "sehr gute" = C1. The level now comes from code when a verified German quote states one: a CEFR code, else the phrase table the profile already used for CVs ([`core/levels.ts`](../core/levels.ts)), read only from the clause that names German ("Fließendes Englisch und gute Deutschkenntnisse" = B2). The card says so: `Read as C1 from "sehr gut".` The `stepstone-agency-aue` case now expects C1.

| Run (`off`, 3 reps) | Fields | German level | Private set |
| --- | --- | --- | --- |
| 28 cases, level from code | 100% (99–100%) | 100% (48/48) | 100% |

The rule changed the level in 3 of 87 analyses, all in `held-out-salary-monthly`: "Gute Deutschkenntnisse" came back as another level and was set to the expected B2. The one remaining miss is unrelated (`salary-up-to`, German `implicit` instead of `none`, 1 of 3). Cost: ~$0.03.

## Prompt v4 (13.12.2026): seniority from the years asked for

On real ads seniority came back `unspecified` for 4 of 6 jobs: without "Senior" or "Junior" in the title the model left it empty, though the ad asked for, say, five years. The prompt now says: a level word in the title decides; without one, the years of experience asked for do (up to 1 year or graduates: junior; 2–4: mid; 5+: senior), quoted. Seniority is now graded in five more cases that state years (`salary-k-range`, `salary-up-to`, `german-b2-cefr`, `stepstone-en-remote`, and `werkstudent-hourly` as intern), `de-implicit` expects `mid` (it accepted `unspecified`), and two new cases have no level word in the title: `years-senior-de` (5 years) and `graduate-junior-en`.

| Run (`off`, 3 reps) | Fields | Seniority | Private set |
| --- | --- | --- | --- |
| First wording, 30 cases | 99% | 90% (57/63) | 100% |
| "4+ years" spelled out as mid | 100% | 100% (63/63) | 100% |

The first wording lost `salary-k-range` and `stepstone-en-remote`: the model read "4+ years" as senior in every rep. Spelling out that a plus doesn't change the band fixed both. Cost: ~$0.07.

## XING (13.12.2026)

The XING content script writes the page in the same shape: company, title, then the header facts XING shows ("Nürnberg · Full-time · €70,000 – €100,000 · On-site · 5 days ago"), then the posting. XING's interface is English or German; both are read ("Employment type" / "Art der Beschäftigung", "employer salary" / "Unternehmensangabe"). XING's own salary estimate is left out. One case in this shape, prompt unchanged (v4): `xing-header-salary`, where the salary is only in the header. `off`, 3 reps, with the two StepStone cases: 100%, ~$0.004.
