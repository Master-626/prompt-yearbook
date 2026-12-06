# Delivery verification

Verified on **December 6, 2026**. The application source was copied into a clean directory with no `node_modules`, build output, or test artifacts. A fresh install from the supplied lockfile succeeded, and file hashes confirmed that the tested source matched the delivered repository. This file records actual checks, rather than a list of proposed tests.

## Environment

- Node.js **24.22.3**, npm **11.19.1**, Linux.
- Vite **6.4.6**, TypeScript **5.8.3**, React **19.1.0**.
- Vitest **4.1.12**, Playwright **1.65.2**.
- Headless Chromium **158.0.8127.0**, using ordinary Playwright browser settings. Browser web security and the app's production content policy were enabled.
- The committed CI workflow is configured for Node.js 22. The remote GitHub Actions workflow was not executed during this delivery.

The sandbox had a Chromium launcher without its underlying binary, and the normal Playwright browser CDN was unavailable. A temporary packaged Chromium runtime was used solely for verification. It is not a project dependency and is not included in the ZIP. On a normal development machine, use `npx playwright install chromium` followed by `npm run test:e2e`.

## Required gates

| Check | Result |
|---|---|
| `npm ci` in an empty dependency directory | Passed; installed from `package-lock.json` without changing it |
| `npm run lint` | Passed with zero ESLint warnings or errors |
| `npm test` | **89 tests passed across 10 test files** |
| `npm run build` | Passed: strict TypeScript check and production Vite build |
| `npm audit --audit-level=low` | **0 known vulnerabilities** reported for the supplied dependency graph at verification time |
| `npm run test:e2e` with the available Chromium executable | **12 browser tests passed** against the production preview |

The install/build commands emit non-fatal dependency/tooling notices: development-package deprecations, upstream Zod comments containing tree-shaking annotations, and Vite's advisory for a main bundle above 500 kB before gzip. The final main bundle was approximately **568 kB / 182 kB gzip**. These notices did not fail compilation or the browser checks. An audit result is a point-in-time advisory check, not a claim that the software is free of defects.

## Unit-test coverage

The **24 parser/statistics tests** cover format recognition and unknown files; ChatGPT edited branches and hidden/injected records; Claude typed-text precedence; Gemini unthreaded JSON activity, supported HTML, multiline prompts, and unrelated HTML rejection; archive candidate selection, unsafe paths, size limits, and nesting; overlapping snapshots and reversible source removal; exact-file duplicate reporting; title/body equality checks; timezone/year filtering, daylight-saving boundaries, and missing dates.

Golden sample tests assert the deterministic 2025, 2026, and All results, including hourly bins and assistant-model coverage. In particular, the sample has **48 prompts, 6 identified conversations, 8 active days, and a 5-day streak in 2026**, and **53 prompts and a 7-day streak in All**.

The **58 AI/export tests** cover outgoing allowlists and title screening; provider-specific request URLs, headers, and bodies; custom base URL normalization; bounded response reading; strict output validation; saved-key binding and removal; no calls before explicit generation; timeout/cancel/stale-result handling; copied-title normalization; export ordering, dimensions, failure/cancel behavior, canvas cleanup, and loading fallback font glyphs before availability checks.

The **7 localization tests** cover equal key sets, matching placeholders, translated content, browser-locale detection, and quantity formatting. The AI panel has its own translation-parity coverage in its module tests.

## Production-browser checks

All twelve tests passed:

1. The synthetic sample opens through real workers, reports exact totals for 2026/2025/All, supports keyboard navigation, and makes no external requests during ordinary local use.
2. ChatGPT, Claude, and Gemini JSON imports run through the real worker pipeline; repeated identical files do not inflate totals.
3. A numbered ChatGPT export ZIP and Gemini HTML import correctly; imported script/image content is not executed or fetched.
4. An unsupported additional file produces a friendly error while preserving the existing report.
5. Reduced motion disables autoplay, and all **40 combinations of eight cards and five locales** fit their allocated text regions for the canonical 2026 sample.
6. A real single-card PNG downloads at **1080 × 1920**. The complete ZIP contains exactly the eight ordered PNGs, each at that resolution; ZIP CRC validation succeeds.
7. A real Simplified Chinese PNG downloads with local CJK fonts and the expected dimensions.
8. A mocked OpenAI-compatible request occurs only after **Generate note**; the payload has no selected titles by default, the saved key can be forgotten, and changing the selected period invalidates the applied AI note.
9. Explicit playback advances after eight seconds; manual navigation pauses it.
10. Clearing imported data while an export is pending removes its hidden snapshot, cancels the download, and preserves the clear-data confirmation.
11. The reader fits a **390 × 844** viewport without horizontal overflow and exposes its navigation/download controls.
12. The landing and story pages have **no serious or critical violations in the automated axe-core checks** used by the suite.

Additional browser inspection covered the desktop landing, card typography, Spanish/Japanese layouts, small-sample/All-year states, and a 375-pixel-wide mobile reader. Measured font overhangs were corrected rather than hidden. The Spanish All-years cover was rechecked after its height adjustment. The maximum permitted English note body fit; a headline that exceeded the two-line layout correctly retained the local note and showed an explanatory message.

A separate local-development smoke check also opened the sample through Vite's development server and real workers with no page errors. The production preview retained the content policy, and the final Spanish All-years cover reported 53 prompts with no text overflow.

## Practical limits

- Provider requests were **mocked**. No real API keys were used, no paid generation was performed, and no account-specific CORS, permissions, billing, model availability, or retention setting was exercised.
- Browser execution was verified in Chromium. Safari, Firefox, actual mobile hardware, native share sheets, and every mobile download behavior were not exercised. A prepared-file download control is included for browsers that require another user gesture.
- Provider fixtures are fabricated and cover the implemented schema variants. This does not establish compatibility with every historical or future export. Gemini HTML/action recognition is deliberately limited to supported English layouts, independently of the five UI languages.
- Very large exports were checked through explicit limits and synthetic regressions, not through every device-memory limit. ZIP64, encrypted, nested, and true spanned archives receive extraction guidance rather than being imported.
- Automated accessibility checks supplement the implemented keyboard/text-view/reduced-motion features; they are not a complete assistive-technology audit.

## Archive contents

The deliverable includes application source, the pinned manifest and lockfile, tests, CI and Pages workflows, English/Chinese README, implementation notes, MIT license, and original font license notices. Dependency directories, build output, browser binaries, test downloads, screenshots, traces, temporary exports, and API credentials are excluded. Only the single repository ZIP is provided as the delivery artifact.
