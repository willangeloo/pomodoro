# ADR-0001: Technology stack and packaging

- **Status:** accepted · 2026-12-23
- **Contract items that drive it:** N1–N6, N8, N10, plus P-F3-01/02 and P-F7-01

## Context

A small, private, offline timer. Windows 10/11 x64 is the main target. The download must be 20 MB or less, idle memory 150 MB or less, and it must be usable in 2 seconds. Installing must need no admin rights. The logic must be reusable in a later Android app, and the UI must be testable in headless Chrome in this Linux environment.

## Options compared

| | **Tauri 2 + TypeScript** | Electron + TypeScript | Rust + egui (native UI) | Flutter desktop |
|---|---|---|---|---|
| N1 installer, no admin | NSIS per-user installer built in | electron-builder per-user | needs own installer script | needs own installer script |
| N2 download ≤ 20 MB | expected 2–5 MB (uses the system WebView2) | about 80–100 MB: **fails** | about 3–6 MB | about 10–15 MB |
| N3 idle memory ≤ 150 MB | plausible, must be measured (WebView2 is several processes) | usually above 150 MB | about 50 MB | about 80–120 MB |
| N4 usable in 2 s | plausible, must be measured | 1–3 s | under 1 s | about 1 s |
| N7 accessibility, Unicode, scaling | browser engine: strong | strong | weak emoji and screen-reader support | good |
| N8 Android later | same project has an Android target | no | possible, weak text input | strong |
| UI testable here in Chrome | yes, same HTML/JS | yes | no | partly |

The sizes and memory figures in this table are expectations from general knowledge, not measurements. The measured values for the chosen stack are in the final report in `eval/RUN_LOG.md`.

## Decision

**Tauri 2 (Rust shell) + TypeScript + Preact, built with Vite.**

- Electron fails N2 outright. egui fails the Unicode/accessibility side of N7 and P-F2-06, and cannot be tested in Chrome. Flutter is viable, but its toolchain is not available from the hosts this environment can reach.
- **Preact** (one small MIT package) instead of hand-written DOM updates: the lists, forms and dialogs need keyed updates that keep keyboard focus.
- **Vite 7, not 8:** Vite 8 depends on `lightningcss`, which is MPL-2.0. **TypeScript 6, not 7:** `typescript-eslint` 8 supports TypeScript below 6.1.
- **Tauri 2.x stable, not 3.0 alpha.**
- **Tests:** Vitest for logic, Playwright driving Chrome for the UI, `cargo test` for the file-storage code.
- **Storage:** one JSON file, written atomically (temporary file, then rename). Ten blocks a day for ten years is under 10 MB, so a database is not justified.

## Consequences

- Windows needs the WebView2 runtime. Windows 11 includes it and Windows 10 normally has it. If it is missing, the *installer* (not the app) downloads it from Microsoft.
- Hidden browser windows throttle timers. The app therefore computes time from timestamps and gets its wake-ups from a Web Worker, which is not subject to the intensive (once a minute) throttling of hidden pages.
- Tauri pulls in a few MPL-2.0 crates (`option-ext`, and the HTML/CSS parsing crates used by its tooling: `cssparser`, `cssparser-macros`, `dtoa-short`, `selectors`). MPL-2.0 is file-level copyleft: using the crates unmodified puts no condition on this app's own code. They cannot be removed without dropping Tauri. They are listed as explicit exceptions in the licence check, so any new one fails CI.
- A Windows build cannot run here. GitHub Actions builds it, and checks size, memory and start time on a Windows runner.
