# Eval report

2026-12-13 · claude-haiku-5-5 · prompt v4 · 3 reps per model variant · 30 synthetic cases, 1 private cases

Fields: share of graded fields (company, seniority, workplace, location, contract, salary, German requirement and level, English, visa, relocation) that match the expected value, with the range over reps. Stack: expected skills found with the right requirement. No made-up skills: skills that must not appear did not. Quotes: quotes found in the posting. Input tokens include cached ones; cost is per analysis at Haiku 5.5 prices. Errors: attempts with no answer (not scored).

## Summary: synthetic set

| Variant | Settings | Fields | Stack | No made-up skills | Quotes verified | Input tok | Output tok | Cached | $/analysis | p50 s | p90 s | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **off** | effort low, thinking disabled | 100% (100%–100%) | 100% | 100% | 100% | 4,846 | 516 | 94% | $0.00033 | 2.6 | 3.0 | 0 |

## Summary: private set

| Variant | Settings | Fields | Stack | No made-up skills | Quotes verified | Input tok | Output tok | Cached | $/analysis | p50 s | p90 s | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **off** | effort low, thinking disabled | 100% (100%–100%) | – | – | 100% | 6,404 | 1,066 | 71% | $0.00076 | 4.2 | 4.6 | 0 |

## Per field (synthetic set, all reps)

| Field | off |
| --- | --- |
| company | 100% (90) |
| seniority | 100% (63) |
| workplace | 100% (84) |
| location | 100% (69) |
| salary | 100% (51) |
| german | 100% (90) |
| germanLevel | 100% (54) |
| english | 100% (45) |
| visaSponsorship | 100% (18) |
| relocation | 100% (18) |
| contract | 100% (33) |
| hiringParty | 100% (27) |

## Misses (synthetic set)

**off**: none

