# Eval report

2026-12-09 · claude-haiku-5-5 · prompt v3 · 3 reps per model variant · 26 synthetic cases, 1 private cases

Fields: share of graded fields (company, seniority, workplace, location, contract, salary, German requirement and level, English, visa, relocation) that match the expected value, with the range over reps. Stack: expected skills found with the right requirement. No made-up skills: skills that must not appear did not. Quotes: quotes found in the posting. Input tokens include cached ones; cost is per analysis at Haiku 5.5 prices. Errors: attempts with no answer (not scored).

## Summary: synthetic set

| Variant | Settings | Fields | Stack | No made-up skills | Quotes verified | Input tok | Output tok | Cached | $/analysis | p50 s | p90 s | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **off** | effort low, thinking disabled | 99% (99%–99%) | 100% | 100% | 100% | 4,596 | 509 | 91% | $0.00034 | 2.2 | 2.7 | 0 |

## Summary: private set

| Variant | Settings | Fields | Stack | No made-up skills | Quotes verified | Input tok | Output tok | Cached | $/analysis | p50 s | p90 s | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **off** | effort low, thinking disabled | 100% (100%–100%) | – | – | 100% | 6,160 | 924 | 70% | $0.00069 | 3.5 | 3.5 | 0 |

## Per field (synthetic set, all reps)

| Field | off |
| --- | --- |
| company | 100% (78) |
| seniority | 100% (42) |
| workplace | 100% (72) |
| location | 100% (57) |
| salary | 100% (45) |
| german | 99% (78) |
| germanLevel | 93% (45) |
| english | 100% (39) |
| visaSponsorship | 100% (18) |
| relocation | 100% (18) |
| contract | 100% (24) |
| hiringParty | 96% (24) |

## Misses (synthetic set)

**off**

- `agency-fixed-term` germanLevel: want C1, got native (1/3)
- `en-implicit-clients` hiringParty: want direct_employer, got unspecified (1/3)
- `header-salary-chip` german: want none, got implicit (1/3)
- `held-out-salary-monthly` germanLevel: want B2, got null (1/3)
- `werkstudent-hourly` germanLevel: want C1, got native (1/3)
