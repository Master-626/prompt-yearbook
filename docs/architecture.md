# Implementation notes

This document describes the shipped implementation. Product text and locale dictionaries are part of the source; no runtime content service is required.

## Runtime boundaries

| Boundary | Responsibility | Data retained |
|---|---|---|
| React/main thread | File selection, controls, summaries, card rendering, explicit AI and image-export actions | File handles during import; aggregate reports; screened title candidates; current note; prepared download; optional key |
| Short-lived parser worker | ZIP preflight, selected-member inflation, UTF-8/JSON/HTML parsing, message normalization, fixed-vocabulary theme analysis | Raw input and message text only while parsing that file |
| Session analysis worker | Deduplication, reversible source snapshots, filters, calendar counts, model coverage, summary revision | Bounded normalized records and screened title metadata in memory |
| Optional provider request | One user-confirmed request to the selected API | Strictly constructed aggregate payload and any explicitly selected screened titles; no full summary serialization |
| Export stage | One final-state card at a time, font embedding, PNG capture, ZIP assembly | PNG bytes and a temporary canvas; the canvas is released after each capture |

`src/services/engine.ts` creates the workers through Vite's `new URL(..., import.meta.url)` mechanism. A `MessageChannel` connects each parser directly to the analysis worker; the main thread receives import progress, safe diagnostics, and summaries. There is no application server, service worker, analytics SDK, or report persistence database.

Every file is its own import transaction. A failed or canceled new file does not remove committed imports. Source removal rebuilds the winning records from the remaining snapshots, so removal is reversible at the data-selection level even when two exports disagree about a message's revision.

## Import and counting rules

The parser detects structures, not merely filenames. Archive member names limit which entries are decompressed, and schema checks then determine the provider. It ignores media, profile files, and unrelated products. It rejects unknown JSON/HTML with a safe error code rather than attaching or executing it in the page.

The limits are centralized in `src/core/limits.ts`: 20 sources, 100 MiB per ZIP, 50 MiB per plain file/candidate member, 200 MiB selected input, 150 MiB retained expanded input, 10,000 ZIP entries, 250,000 retained record variants, and 64 levels of structural nesting. Lexical analysis considers at most 32,768 code points per user message; identity fingerprints cover the full eligible text first. These are application limits, not a promise that every device can process the maximum.

ChatGPT's visible user nodes across edited branches count as distinct submissions. Claude's typed text blocks take precedence over duplicated legacy text. Gemini's supported `Prompted` activity records count as user messages; a field called `title` is prompt content and is not eligible for AI title sampling. Without an explicit supported conversation identifier, a Gemini event remains unthreaded. HTML is tokenized with `htmlparser2` inside the worker and never inserted into a live document.

Stable IDs are namespaced by provider and conversation. If IDs are unavailable, a shared random session salt and a digest of role, provider, timestamp, conversation, full normalized text, and attachment presence provide conservative deduplication. Identical unknown-identity events cannot always be distinguished; fallback use is reported. Clearing/replacing the session rotates the salt.

Year/day/hour counts use the selected IANA timezone. Consecutive dates, rather than elapsed multiples of 24 hours, determine streaks. Time-based measures omit undated prompts; volume/themes include them only in All. A time coverage flag remains partial if enabled sources contain undated prompts that might belong to the chosen year. Provider shares use user messages; model coverage uses eligible observed assistant messages. These denominators must not be mixed.

Themes and keywords come from a fixed multilingual vocabulary. They are approximate lexical matches, not an inference about a person's identity, abilities, or sensitive traits. Unrecognized raw model IDs are grouped for presentation rather than printed onto cards.

## Presentation and localization

`src/cards/YearbookCard.tsx` renders the same eight templates in the reader and the export stage. Each card has a logical 360 × 640 canvas and a bounded content region. PNG output is 1080 × 1920. Local fonts and their original license notices ship through the build. CJK families load only when the corresponding language is used.

Playback is manual by default, with an explicit play control and eight seconds per card. Focus/navigation, hidden-tab state, overlays, and reduced-motion preferences stop it. The text summary supplies an alternative to the illustrated sequence.

The app supports `en`, `zh-Hans`, `zh-Hant`, `ja`, and `es`. The browser language is used until the user selects a language. Locale tests check key parity and placeholder compatibility. The AI panel's separate translation tables are also checked. UI language support does not claim support for every localized provider export layout.

The hidden export stage is laid out offscreen, not `display:none`. It freezes a summary/locale/note snapshot, renders final animation states, checks text fit, embeds only font subsets needed by that card's code points, and captures sequentially. A failed or canceled batch never returns a partial ZIP. Exported filenames are generated by the app and do not contain source filenames.

## Optional AI boundary

The modules under `src/ai/` separate configuration, storage, title screening, payload construction, provider request construction, bounded network I/O, and response validation. Changing a provider or custom base clears credentials in the panel to prevent sending a saved key to a new destination. Loading the panel, entering a key, saving a key, or selecting a title never starts a network request.

The user reviews an immutable request snapshot. It contains aggregate counts, broad fixed themes, provider counts, the requested language and period, and zero titles by default. At most three short, screened genuine ChatGPT/Claude titles can be selected. Gemini activity titles, message bodies, exact activity dates/hours, arbitrary keywords, filenames, IDs, and raw model labels are excluded by construction. Screening cannot prove that a title is free of personal information; the UI requires deliberate selection.

The request uses `credentials: omit`, `referrerPolicy: no-referrer`, no streaming, no automatic redirects/retries, a 45-second client timeout, a 16 KiB request-body limit, and a 64 KiB response limit. Provider response text must parse as the exact expected JSON object and pass length/plain-text checks. The user previews it, then explicitly applies it. Summary revision and locale checks prevent applying stale text.

OpenAI, OpenRouter, and custom compatible services use Chat Completions. A custom HTTPS **base URL** is normalized to `/chat/completions`; a complete endpoint ending in that suffix is also accepted. Anthropic uses Messages and the documented direct-browser header; Gemini uses `generateContent` and an API-key header. Model IDs are user supplied; no model catalog is fetched. Browser/account restrictions yield a friendly error and leave the local signature available.

The following official references informed the provider adapters; provider contracts can change:

- [OpenAI Chat Completions](https://platform.openai.com/docs/api-reference/chat/create)
- [OpenRouter Chat Completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request)
- [Anthropic Messages](https://platform.claude.com/docs/en/api/messages/create)
- [Anthropic authentication and browser restrictions](https://platform.claude.com/docs/en/manage-claude/authentication)
- [Gemini generateContent](https://ai.google.dev/api/generate-content)

## Persistence and clearing

Only namespaced preferences and an explicitly saved API configuration/key use localStorage. Parsed exports, message records, candidate titles, summaries, notes, and PNG/ZIP blobs are memory-only. Forgetting a key removes saved/active credentials and aborts pending client work; it does not revoke the provider credential or retract a received request. Cross-tab key removal notifies an open panel. Clear imported data ends the report session while retaining preferences and a deliberately saved key. Reset everything clears this application's own state and namespaced preferences as well.

The content security policy ships in the production `index.html`; it permits local scripts/assets, local workers, image/font data used for export, and HTTPS connections for the explicitly selected custom API. Vite's development-only React refresh preamble requires omitting that meta policy in development. Test actual privacy/export behavior with the production preview.

## Verification and extension points

`npm run lint`, `npm test`, and `npm run build` are the CI gate. Browser tests in `tests/e2e` exercise the production build with actual workers and downloads; network requests for optional AI are intercepted with fabricated responses. See `VERIFICATION.md` for the checks run on this delivery.

Add a parser variant only with a small synthetic fixture, a documented detection rule, and meaningful assertions. Add a new outgoing field only by changing the payload schema, request preview, privacy copy, and boundary tests together. Keep model output as plain text and keep all eight local cards functional without a key.
