# Test plan

Every contract id and what proves it. Test names start with the contract id.

- **unit**: Vitest, `tests/unit/`, no browser and no real clock. Run: `npm run test`
- **e2e**: Playwright driving Chrome on the built web UI, `tests/e2e/`, with a fake clock. Run: `npm run test:e2e`
- **rust**: `cargo test` in `src-tauri/`
- **check**: a script or CI step
- **manual**: owner, on Windows, using `docs/MANUAL_CHECKS.md`

| Id | Proof |
|---|---|
| P-F1-01 | unit: initial state · e2e: fresh start shows Focus 25:00 and Start |
| P-F1-02 | unit: remaining time and mm:ss formatting · e2e: counts down each second |
| P-F1-03 | unit: pause/resume · e2e |
| P-F1-04 | unit: full cycle, 4th block, other intervals · e2e: focus ends, short break is next |
| P-F1-05 | unit: skip from each block type · e2e |
| P-F1-06 | unit: reset while running, paused, idle · e2e |
| P-F1-07 | unit: limits 1/90, 2/10, outside, non-whole · e2e: visible message and old value kept |
| P-F1-08 | unit: one late tick gives the right time, late end · e2e: clock jumps with no ticks between |
| P-F1-09 | e2e: block type and cycle count visible in every view, also at 360 px and in compact mode |
| P-F1-10 | e2e: document title while running · unit: window port gets the title |
| P-F1-11 | e2e: Space toggles; typing a space in a text field does not |
| P-F1-12 | unit: off by default, on starts next block · e2e: setting |
| P-F2-01 | unit: 1/200/201 characters, blank, estimate 1/20/0/21 · e2e |
| P-F2-02 | unit: edit, delete, reorder · e2e incl. confirmation and cancel |
| P-F2-03 | unit: only completed blocks credit the active task · e2e: "2 / 4" |
| P-F2-04 | unit: done/undo · e2e: collapsible Done list |
| P-F2-05 | unit: history keeps task name after delete · e2e |
| P-F2-06 | unit: round trip · e2e: accents and emoji after reload · rust: UTF-8 round trip |
| P-F3-01 | unit: sound and notification with ended and next block, for each block type · e2e: Notification stub |
| P-F3-02 | check: `scripts/check-minimised-windows.ps1` in CI (the block ends on time while minimised on Windows) · manual: sound and notification |
| P-F3-03 | unit: mute stops sound, not notification · e2e: setting |
| P-F3-04 | unit: notifier throws/rejects → sound and in-app alert · e2e: permission denied |
| P-F4-01 | unit: record fields for completed and interrupted |
| P-F4-02 | unit: interrupted excluded from every total |
| P-F4-03 | unit: today's totals · e2e |
| P-F4-04 | unit: week Monday–Sunday, Sunday edge, daylight-saving week · e2e |
| P-F4-05 | unit: 7 days with zeros · e2e: 7 bars |
| P-F4-06 | unit: block across midnight |
| P-F4-07 | unit: order and filter · e2e |
| P-F5-01 | unit: save and load · e2e: reload · rust: write, reopen, read |
| P-F5-02 | unit: load with a running block · e2e: reload mid-block |
| P-F5-03 | e2e: default follows system, light, dark |
| P-F5-04 | unit: invalid JSON/shape → copy kept, empty data, notice · e2e: notice · rust: bad file renamed, not lost |
| P-F5-05 | check: README section |
| P-F6-01 | unit: header, quoting of comma/quote/line break · e2e: downloaded file |
| P-F6-02 | unit: backup content and version · e2e: downloaded file |
| P-F6-03 | unit: export → import round trip · e2e: confirm and cancel |
| P-F6-04 | unit: not JSON, wrong format, wrong version, bad fields; data unchanged · e2e: message |
| P-F7-01 | e2e: compact view content and start/pause · check: desktop build under Xvfb is resized and "above" (done by hand, result in the run log) · manual on Windows |
| N1 | check: release workflow; CI builds the same installer on every pull request; per-user install mode · owner pushes the tag |
| N2 | check: CI fails when the installer is over 20 MB |
| N3 | check: `scripts/measure-windows.ps1` on the Windows runner · manual |
| N4 | check: same script, launch to visible, rendered window · manual |
| N5 | e2e: no request leaves the app's own origin · check: content security policy, no HTTP client in our code; `scripts/measure-windows.ps1` lists connections of all processes of the app |
| N6 | check: dependency list and source review |
| N7 | e2e: keyboard-only paths (tasks, reorder, edit, settings, import, history, compact), visible focus, contrast in both themes, no overflow 360–1920 px and at 125%/150%, confirmations |
| N8 | check: `src/core` is type-checked without DOM types and lint forbids platform imports · doc: `docs/ARCHITECTURE.md` |
| N9 | check: `.github/workflows/ci.yml` runs and is green |
| N10 | check: lockfiles committed, `scripts/check-licenses.mjs` |
| N11 | check: files exist, README sections |
| N12 | unit: scan of UI source finds no hard-coded text; all text in `src/i18n/en.ts` |

## Contract 2.0 (v0.2.0)

`P-F1-05`, `P-F1-07` and `P-F2-01` to `P-F2-04` are replaced; their tests are gone or were moved to the ids below.

| Id | Proof |
|---|---|
| P-F8-01 to 05 | e2e: `pages.spec.ts`, `alerts.spec.ts`, `compact.spec.ts` |
| P-F9-01 to 06 | unit: `profiles.test.ts` · e2e: `profiles.spec.ts` |
| P-F10-01 to 08 | unit: `presets.test.ts` · e2e: `presets.spec.ts` |
| P-F11-01 to 10 | unit: `runs.test.ts` · e2e: `runs.spec.ts` |
| P-F12-01 to 07 | unit: `delay.test.ts` · e2e: `delay.spec.ts` |
| P-F13-01 to 07 | unit: `quick-break.test.ts` · e2e: `quickbreak.spec.ts` |
| P-F14-01 to 03 | unit: `leap.test.ts` · e2e: `leap.spec.ts` |
| P-F15-01 to 03 | unit: `conversion.test.ts` · e2e: `conversion.spec.ts` · rust: `keep_copy` · check: `scripts/check-upgrade-windows.ps1` in CI |
| P-F15-04 | unit: `export.test.ts` |
| P-F15-05 | unit: version numbers agree · check: `release.yml` compares them with the tag; the release page is looked at after publishing |
| P-F15-06 | check: `scripts/check-upgrade-windows.ps1` in CI (silent installer) · manual: the installer's question |


## Contract 2.1 (v0.3.0)

"Windows CI" is `scripts/check-minimised-windows.ps1`, which uses the installed app on a Windows computer of GitHub. That computer has no sound device.

| Id | Proof |
|---|---|
| P-F16-01, 02, 04 | Windows CI · manual |
| P-F16-03, 05 | unit: `tray.test.ts` · e2e: `smallwindow.spec.ts` · manual: the menu |
| P-F17-01, 02, 04 | unit: `mini-player.test.ts` · e2e: `popup.spec.ts`, `smallwindow.spec.ts` · Windows CI · manual |
| P-F17-03 | Windows CI: focus, taskbar, place · manual: scaling |
| P-F18-01 to 07 | unit: `balloon.test.ts` · e2e: `smallwindow.spec.ts`, `popup.spec.ts` · Windows CI |
| P-F19-01 to 05 | unit: `time-up.test.ts` · e2e: `smallwindow.spec.ts`, `popup.spec.ts` · Windows CI |
| P-F20-01, 02, 06, 07 | unit: `sound.test.ts` · e2e: `sound.spec.ts` |
| P-F20-03, 04, 05 | unit: when it lowers and restores · rust: `volume.rs` (which volume goes back) · manual: real programs |
| P-F21-01 to 05, 09 to 11 | unit: `updates.test.ts` · e2e: `updates.spec.ts` · rust: allowed addresses |
| P-F21-06, 07, 08, 12 | unit: `updates.test.ts`, `device-data.test.ts` · check: `update-test.yml`, a real update on Windows, with all refusals |
| P-F21-13 | unit: `update-info.test.ts` · check: the release itself |
| N3, N5 | Windows CI: memory with the small window open, no connections without a click · e2e: no requests |
