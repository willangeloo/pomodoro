# Run log: Pomodoro, run 1 (solo + subagents)

- **Arm:** solo + subagents · **Surface:** Claude Code cloud session
- **Model / effort at start:** claude-opus-5-6 (configured and session model, from the session's metadata) · effort: medium
- **Start time:** 2026-12-23T15:10:13Z
- **Contract version:** 1.0

## Next step

M2: act on the `reviewer` and `qa-tester` findings, re-check, then M3 (CI results on Windows, screenshots).

## Milestones

| Milestone | Start (UTC) | End (UTC) | Test runs | Red→green fixes | Stalls | Notes |
|---|---|---|---:|---:|---:|---|
| M0 Plan | 2026-12-23T15:10:13Z | 2026-12-23T15:13:53Z | 0 | 0 | 0 | ADR, test plan, decisions |
| M1 First runnable build | 2026-12-23T15:13:00Z | 2026-12-23T15:22:50Z | 3 | 1 | 0 | F1 to F7 were written against tests prepared in parallel, so M1 and most M2 code arrived together. Start time approximate |
| M2 Must features | 2026-12-23T15:22:50Z | M2END | M2RUNS | M2FIX | 0 | M2NOTE |
| M3 Release & non-functional | | | | | | |
| M4 Final QA & PR | | | | | | |

## Subagent calls

| Time (UTC) | Subagent | Task | Contract ids | Result (one line) |
|---|---|---|---|---|
| 15:16–15:18 | test-writer | Failing unit tests | F1–F6, N12 | 151 tests; 149 failing as "not implemented", 1 for missing UI files; listed assumptions to check |
| 15:16–15:19 | test-writer | Failing e2e tests | F1–F7, N5, N7 | 66 tests listed; could not run before the UI existed; gave useful UI constraints (layout effects, no maxlength) |

## Failure modes

| Time (UTC) | Type | What happened | How it was resolved |
|---|---|---|---|
| 15:11 | assumption checked | The newest published `tauri` crates are 3.0 alphas, `vite` 8 brings an MPL-2.0 package, and `typescript-eslint` does not support TypeScript 7 | Read registry metadata; chose Tauri 2.13, Vite 7, TypeScript 6 (ADR-0001) |
| 15:17 | process | Test files and code for all features were prepared in one step, not one contract item at a time | Tests still came first: the core was written in a scratch folder and copied in after the tests existed |
| 15:24 | slow step | Two release builds of the desktop shell ran back to back; the command went over its 2-minute limit and moved to the background | Later builds run in the background |

## Unrequested changes

| Commit | What | Why |
|---|---|---|
| desktop shell | Single-instance plugin: starting the app twice shows the window already open | Two copies would overwrite each other's data file (P-F5-01) |
| desktop shell | The window stays hidden until the first screen is drawn, 3 s at most | Avoids a white flash, and gives N4 something measurable |
| tests | One extra e2e test: the end-of-block alert must not cover the compact timer | Guards a bug I found in a screenshot (P-F7-01, P-F1-09) |

## Blocked

(none)

## Milestone handoffs

## Final report
