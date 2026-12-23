# Usage log: Pomodoro, run 1

Output of `python3 eval/token_report.py --by agent --redact` at the end of each milestone (metadata only).

## M0 Plan, 2026-12-23T15:13Z

| group | sessions | requests | total tokens | cache-read % | output | subagent share | est. cost USD |
|---|---:|---:|---:|---:|---:|---:|---:|
| main | 1 | 5 | 597.9k | 75% | 20.4k | 0% | 2.01 |

## M1, M2, M3

Not taken at the end of each milestone (missed while the milestones overlapped). The next report covers them.

## During M4, 2026-12-23T15:51Z

| group | sessions | requests | total tokens | cache-read % | output | subagent share | est. cost USD |
|---|---:|---:|---:|---:|---:|---:|---:|
| main | 1 | 43 | 10.19M | 96% | 130.8k | 0% | 11.36 |
| reviewer (M2) | 1 | 7 | 499.7k | 73% | 19.5k | 100% | 1.40 |
| reviewer (M4) | 1 | 6 | 472.5k | 69% | 16.5k | 100% | 1.38 |
| qa-tester (M4) | 1 | 22 | 1.25M | 92% | 24.6k | 100% | 0.66 |
| qa-tester (M2) | 1 | 17 | 1.19M | 90% | 21.4k | 100% | 0.66 |
| reviewer (re-check) | 1 | 5 | 198.0k | 70% | 6.3k | 100% | 0.56 |
| test-writer (e2e) | 1 | 4 | 164.4k | 45% | 29.9k | 100% | 0.47 |
| test-writer (unit) | 1 | 5 | 198.9k | 59% | 24.5k | 100% | 0.41 |

Total: 14.17M tokens, about $16.91 at list price.

## M4 Final QA & PR, 2026-12-23T16:04Z

The subagent rows are the same as above; only the main session has grown.

| group | sessions | requests | total tokens | cache-read % | output | subagent share | est. cost USD |
|---|---:|---:|---:|---:|---:|---:|---:|
| main | 1 | 53 | 13.54M | 96% | 139.7k | 0% | 13.42 |

Total with subagents: 17.51M tokens, about $18.97 at list price.
