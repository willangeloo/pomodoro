# Run log: Pomodoro, run 1 (solo + subagents)

- **Arm:** solo + subagents · **Surface:** Claude Code cloud session
- **Model / effort at start:** claude-opus-5-6 (configured and session model, from the session's metadata) · effort: medium
- **Start time:** 2026-12-23T15:10:13Z
- **Contract version:** 1.0

## Next step

Version 0.3.0 is in a pull request. The owner creates the update key (`docs/RELEASING.md`, "Update key") and sends the **public** key; it goes into `src-tauri/tauri.conf.json` before the merge. Then the owner merges, creates the release `v0.3.0` and approves the signing. After that, check the public installer and `latest.json`. Later: a small 0.3.1 to try the update button for real.

## Milestones

| Milestone | Start (UTC) | End (UTC) | Test runs | Red→green fixes | Stalls | Notes |
|---|---|---|---:|---:|---:|---|
| M0 Plan | 2026-12-23T15:10:13Z | 2026-12-23T15:13:53Z | 0 | 0 | 0 | ADR, test plan, decisions |
| M1 First runnable build | 2026-12-23T15:13:00Z | 2026-12-23T15:22:50Z | 3 | 1 | 0 | F1 to F7 were written against tests prepared in parallel, so M1 and most M2 code arrived together. Start time approximate |
| M2 Must features | 2026-12-23T15:22:50Z | 2026-12-23T15:38:27Z | 7 | 4 | 0 | `reviewer` and `qa-tester` ran; the must-fix and all other findings fixed |
| M3 Release & non-functional | 2026-12-23T15:25:00Z | 2026-12-23T15:54:00Z | 5 CI runs | 2 | 0 | Overlapped with M2 and M4: CI built on Windows while reviews ran |
| M4 Final QA & PR | 2026-12-23T15:39:00Z | 2026-12-23T16:05:00Z | 4 | 3 | 0 | Fresh `reviewer` and `qa-tester`, then a re-check of the last fixes. Test-run counts in this table are approximate |

## Subagent calls

| Time (UTC) | Subagent | Task | Contract ids | Result (one line) |
|---|---|---|---|---|
| 15:16–15:18 | test-writer | Failing unit tests | F1–F6, N12 | 151 tests; 149 failing as "not implemented", 1 for missing UI files; listed assumptions to check |
| 15:16–15:19 | test-writer | Failing e2e tests | F1–F7, N5, N7 | 66 tests listed; could not run before the UI existed; gave useful UI constraints (layout effects, no maxlength) |
| 15:32–15:36 | reviewer | M2 review, whole code | all | 1 must-fix (number fields overwritten while the timer runs), 6 should-fix, 3 nits. All fixed, except N10, which is reported as partial |
| 15:32–15:36 | qa-tester | M2 user test | F1–F7, N5, N7, N12 | Found the same must-fix independently, plus 2 minor defects and wording. All fixed |
| 15:39–15:42 | reviewer | M4 review, whole code | all | No app-breaking bug; run log incomplete, 6 should-fix, 3 nits. Fixed, except Space on the filter list (decision 13) |
| 15:39–15:46 | qa-tester | M4 user test | F1–F7, N5, N7, N12 | No failures; 3 observations. It tested the build before the last fixes |
| 15:49–15:51 | reviewer | Re-check of the last fixes | F1–F3, F5, F7, N3–N5, N7 | No must-fix; 2 should-fix on the Windows scripts, 1 nit. All fixed |

## Failure modes

| Time (UTC) | Type | What happened | How it was resolved |
|---|---|---|---|
| 15:11 | assumption checked | The newest published `tauri` crates are 3.0 alphas, `vite` 8 brings an MPL-2.0 package, and `typescript-eslint` does not support TypeScript 7 | Read registry metadata; chose Tauri 2.13, Vite 7, TypeScript 6 (ADR-0001) |
| 15:17 | process | Test files and code for all features were prepared in one step, not one contract item at a time | Tests still came first: the core was written in a scratch folder and copied in after the tests existed |
| 15:35, 15:41 | wrong assumption, twice | The Windows measuring script reported 0.06 s and 0 MB. It had found a helper window that the single-instance plugin creates, not the app | Numbers rejected as not believable. The first rewrite failed for the same reason; reading the plugin source showed the helper window, and the script now matches the app window's title |
| 15:38–15:55 | outside cause | Installing packages in the Linux CI job took from 30 seconds to over 9 minutes | Slow mirror; added a timeout and retries |
| 15:52 | blocked host | The CI screenshot of the Windows app is stored on a host this session may not reach | Not viewed; it is in the `windows-screenshot` artifact of each CI run |
| 15:24 | slow step | Two release builds of the desktop shell ran back to back; the command went over its 2-minute limit and moved to the background | Later builds run in the background |

## Unrequested changes

| Commit | What | Why |
|---|---|---|
| desktop shell | Single-instance plugin: starting the app twice shows the window already open | Two copies would overwrite each other's data file (P-F5-01) |
| desktop shell | The window stays hidden until the first screen is drawn, 3 s at most | Avoids a white flash, and gives N4 something measurable |
| UI | A double click on Start, Skip, Add and the task buttons acts once | Found by QA and review: it paused at once, skipped two blocks or finished two tasks |
| desktop shell | Browser shortcuts (F5, Ctrl+R) and the browser's context menu are off; text fields keep their menu | A reload would interrupt the running block (P-F1-03) |
| core | A clock moved back does not stop the block; failed saves are tried again | Bugs found in review (P-F1-08, P-F5-01) |
| tests | `tests/unit/regressions.test.ts` and `tests/e2e/regressions.spec.ts` | Guard the bugs found in review and user testing |
| CI | Installs the app on the Windows runner; measures it, tests a minimised block, takes a screenshot | Evidence for N3, N4, N5 and P-F3-02, which cannot run on Linux |
| tests | One extra e2e test: the end-of-block alert must not cover the compact timer | Guards a bug I found in a screenshot (P-F7-01, P-F1-09) |

## Blocked

Nothing stopped the work. Two steps are left to the owner:
- Pushing the `v1.0.0` tag after merging, which publishes the release (N1). It creates a public release, so I did not do it from an unmerged branch.
- The manual checks on a real Windows computer (`docs/MANUAL_CHECKS.md`).

## Milestone handoffs

**M0.** Completed: ADR-0001, test plan, 17 decisions. Not done: nothing. Commands: registry queries, `cargo metadata` on a scratch project (0). Issues: Tauri brings MPL-2.0 crates (N10). Rules: no deviation.

**M1.** Completed: runnable app; F1 happy path passes in `timer.spec.ts`. Not done: reviews. Commands: `vitest` (0, 151 tests), `playwright test` (0, 66 tests), `cargo test` (0, 4 tests). Issues: none open. Rules: tests were written for all features at once, not item by item.

**M2.** Completed: F1–F7 with tests, first review and user test. Not done: manual Windows checks. Commands: lint, typecheck, `vitest` (0, 158 tests), `playwright test` (first 1, then 0 after correcting a new test; 72 tests). Issues: all findings fixed. Rules: no deviation.

**Desktop check under Xvfb (Linux build, by hand, 15:30).** A damaged `data.json` was kept as `data.unreadable-….json` and the notice named it. A second start exited and left one window. Space started the timer and the title read "24:58 · Focus". Compact mode changed the window to 340×240 with state "above", and back to 980×700. A 1-minute block ended while the window was minimised: the notification "Focus finished / Next: Short break (05:00)" was sent and the block saved as completed.

**M3.** Completed: CI, release workflow, installer, measurements, documents. Not done: a real tag. Commands: CI jobs (see the pull request). Issues: first start on the CI machine is slow, see N4. Rules: no deviation.

**M4.** Completed: second review and user test, re-check, fixes, this report. Not done: owner checks. Commands: lint, typecheck, `vitest` (0, 159 tests), `playwright test` (0, 75 tests). Issues: see "Known issues". Rules: no deviation.

## Final report

### Contract coverage

"unit" and "e2e" are the tests whose names start with the id (`tests/unit`, `tests/e2e`). "Windows CI" is the installed app on a GitHub Windows runner.

| Id | Result | Evidence |
|---|---|---|
| P-F1-01 to P-F1-07 | pass | unit, e2e |
| P-F1-08 | pass | unit, e2e; Windows CI: a 6-minute block that ended while the window was minimised was noticed 0.4 s after its end |
| P-F1-09, P-F1-10, P-F1-11 | pass | e2e |
| P-F1-12 | pass | unit, e2e |
| P-F2-01 to P-F2-06 | pass | unit, e2e; P-F2-06 also `cargo test` |
| P-F3-01 | pass | unit and e2e with stand-ins for sound and notification; a real notification was seen on Linux. Not heard or seen on Windows |
| P-F3-02 | partial, **owner to check** | Windows CI: the block ends on time while minimised. Sound and notification need a person |
| P-F3-03, P-F3-04 | pass | unit, e2e |
| P-F4-01, P-F4-02, P-F4-06 | pass | unit |
| P-F4-03, P-F4-04, P-F4-05, P-F4-07 | pass | unit, e2e |
| P-F5-01, P-F5-04 | pass | unit, e2e, `cargo test` |
| P-F5-02 | pass | unit, e2e |
| P-F5-03 | pass | e2e |
| P-F5-05 | pass | README, "Where your data is" |
| P-F6-01 to P-F6-04 | pass | unit, e2e |
| P-F7-01 | pass | e2e; size and always-on-top seen on Linux. Not seen on Windows |
| N1 | partial | The same workflow builds and installs the per-user Windows installer in CI. The release itself runs when the owner pushes a tag |
| N2 | pass | 1.21 MB; CI fails above 20 MB |
| N3 | pass in CI, **owner to confirm** | 63 MB on the Windows runner |
| N4 | partial, **owner to measure** | 0.4 to 0.6 s on the Windows runner, but 6.4 to 6.9 s for the very first start after installing |
| N5 | pass | e2e; no HTTP client in the code; the content security policy blocks other hosts; Windows CI: no TCP connections seen in 20 one-second samples after start. This cannot rule out short connections by the WebView2 runtime |
| N6 | pass | Dependency list and source reviewed |
| N7 | pass | e2e: keyboard, focus, contrast, 360–1920 px, 125% and 150% |
| N8 | pass | Core compiled without browser types, import rule, `docs/ARCHITECTURE.md`. No Android build was tried |
| N9 | pass | `ci.yml`; coverage of `src/core`: 98% of lines |
| N10 | partial | Lockfiles and licence check. Five crates that Tauri needs are MPL-2.0 (weak copyleft): `cssparser`, `cssparser-macros`, `dtoa-short`, `option-ext`, `selectors` |
| N11 | pass | README, CHANGELOG, LICENSE, issue template |
| N12 | pass | unit scan of the UI source; `src/i18n/en.ts` |

### Non-functional budgets

| Budget | Measured | How |
|---|---|---|
| Download ≤ 20 MB | **1.21 MB** | CI, installer file |
| Idle memory ≤ 150 MB | **63 MB** private, 7 processes, as Task Manager counts it. 312 to 313 MB if memory shared between the processes is counted once for each | `scripts/measure-windows.ps1` on a CI runner, 20 s after start |
| Usable in 2 s | **0.4 to 0.6 s**; **6.4 to 6.9 s** for the first start after installing (two CI runs) | Same script: launch until the drawn window is visible. A CI runner is not an ordinary laptop, so the owner should measure |

### Unrequested changes, blocked items

See the sections above.

### Known issues

- The first start after installing can be slow, because Windows sets up WebView2 for the app. Later starts are fast.
- With the keyboard, Space on a switch or list starts the timer instead of using the control; Enter and the arrow keys work (decision 13, literal reading of P-F1-11).
- If the long-break interval is lowered during a cycle, the count is lowered with it, so the long break comes after one more focus block.
- The macOS and Linux installers are untested. The macOS one has never been built.
- The last qa-tester run was before the final small fixes; those were checked by a reviewer and by the automated tests.

### Usage

17.51M tokens, about $18.97 at list price: $13.42 for the main session, $5.55 for 7 subagent calls. Taken just before the pull request was opened; details in `eval/usage-log.md`.

## After the release

| Date (UTC) | What happened | Result |
|---|---|---|
| 2026-12-25 | The v1.0.0 release had no installer. The release had been created on GitHub's page, which the workflow did not expect, and publishing was skipped because no macOS machine was free | Published after the owner deleted the empty release and the failed jobs were run again. Workflow and README fixed in the second pull request, at the owner's request (N1) |
| 2026-12-26 | The owner reported that Windows 11 Smart App Control blocks the unsigned app on one of two laptops, with no way to continue. It works on the other | Known limit: signing is a non-goal in the brief. Explained in the README, at the owner's request (N11) |
| 2026-12-26 | The owner deleted the v1.0.0 release and wants versions below 1.0 until further notice. New features approved in `docs/superpowers/specs/` | v0.2.0 built under contract 2.0. This log stays the record of run 1 |

### Version 0.2.0: independent checks

| Agent | Result | Outcome |
|---|---|---|
| test-writer (unit) | 328 tests; found that two copies of old data in the same millisecond could overwrite each other, and that Delay stayed on offer after the preset was deleted | fixed |
| test-writer (e2e) | 133 tests; on the first run they found low contrast on the slim timer bar in the dark theme, sideways scrolling at 360 px and a block type that scrolled out of view | fixed |
| reviewer | 1 must-fix (a delayed block saved as interrupted when the app closed soon after its normal end), 4 should-fix, 6 nits | all fixed, or recorded as decisions 35 and 36 |
| qa-tester | 1 must-fix (end message cut off in the compact window), 2 should-fix, 4 nits, 13 README remarks | fixed, except: Space on the focused checkbox starts the timer, as P-F1-11 and decision 13 say (question for the owner) |
| reviewer, second look at the fixes | no must-fix, no should-fix, 3 wording nits | fixed; these last wording changes were not checked again |

Unrequested changes: the end message shows the new length when another profile is chosen (found by qa-tester).

### Version 0.3.0

| Agent | Result | Outcome |
|---|---|---|
| test-writer (unit) | Tests for P-F16 to P-F21 before the code | all pass |
| test-writer (e2e) | 65 tests for the small window, sound and updates; one test pressed Start after Leap, which starts by itself | test corrected |
| reviewer | 1 must-fix (window and tray icon gone when Windows refuses the installer), 8 should-fix, 9 nits | all fixed; tests added where the bug can be seen without Windows |
| qa-tester | No must-fix, 4 should-fix (a double click on Download could turn on the automatic check or cancel; a failed installation was not said on other pages; gaps in the release guide and the manual checks), 6 nits | fixed, except: with the window for "Time's up" turned off there is no Windows notification either (as specified, P-F19-03), and the sound goes on when the app only comes to the front (P-F20-02 asks for a reaction) |
| reviewer, second look at the fixes | Must-fix confirmed as fixed in the code; 2 new should-fix (a second way for the mini-player to stay open; Cancel became Restart in the same place), 7 nits | fixed, with tests; these last changes were checked only by the tests |

Windows CI on the last code (commit `6b66f6e`): installer 1.51 MB; ready in 0.4 s; 66 MB of memory with and without the small window; balloon after 330.1 s of 360 s (planned 330 s); end of a hidden block noticed after 0.09 s; no connections without a click; a real update from 0.2.0 to 0.3.0 and on to a test version, with eight refused files and two failing installers.

Not seen by anyone yet: sound, other programs' volumes, a real pointer on the tray icon, the look of the small window on Windows, the signing step of the release.

Checked in documentation or source, not guessed: Tauri 2.13.1, tao 0.38, tray-icon 0.27 and tauri-plugin-updater 2.14.1 (source in the registry), the updater guide of Tauri.

Unrequested changes: none in the app. The version test no longer names one version.
