# Prompt Yearbook

**A year of questions, bound together.**

A free, open-source web app that turns AI chat exports into eight shareable yearbook cards. It supports ChatGPT and Claude conversation exports and selected Gemini activity formats.

The basic yearbook works without an account, backend, subscription, or API key. Parsing and statistics run in Web Workers on your device. The interface supports English, 简体中文, 繁體中文, 日本語, and Español.

## Make a yearbook

1. Choose **Try sample** to explore a fictional report, or [get your export](#how-to-get-your-export) and import the relevant ZIP, JSON, or Gemini HTML files.
2. Open your yearbook and choose the year. Open **Settings** to change the timezone or filter providers. Choose **All years** to include undated prompts.
3. Browse the cards or select **Read as text** for exact counts and coverage details. Download a single card as a 1080 × 1920 PNG or all eight cards as a ZIP.

For a spreadsheet, choose **Download hourly counts (CSV)** in the text summary's **By the clock** section. The CSV contains 24 rows (hours 0–23, including zero counts) for the selected period, timezone, and providers. Only dated prompts count. The button appears when the report has usable timestamps. The file contains aggregate counts and is generated locally.

## Run locally

Requirements: **Node.js 22 or newer**, npm, and a current browser.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, including `/prompt-yearbook/`. To check and preview the production build:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

The committed `package-lock.json` is the reproducible install source. Direct dependency versions are pinned. There are no environment variables or developer API keys to configure.

## What you get

- One import zone for multiple provider ZIP/JSON files and supported Gemini HTML files.
- Eight 9:16 cards: cover, volume, clock, daily streak, themes, tools, yearbook signature, and closing page.
- Year selection, including 2026, 2025, detected years, and All; an editable reporting timezone.
- Deduplication across overlapping exports and visible missing-data warnings.
- Local themes and matched keywords from a fixed multilingual vocabulary.
- A useful local signature without a key; optional AI wording with a reviewed, bounded payload.
- Locally generated PNG downloads and one ZIP containing the complete card set.
- Keyboard navigation, manual playback by default, reduced motion, and a readable text summary.
- Self-hosted fonts and no vendor logos, trackers, external font CDN, or runtime CDN scripts.

## Privacy: what stays local

Imported chat files, full message bodies, attachments, account metadata, and source identifiers are **not uploaded**. Parser workers normalize only the fields needed for local statistics. Reports and imported data remain in memory for the current tab; refreshing or closing it ends the report session. They are not saved to IndexedDB or a server.

There is no analytics, advertising, or error-reporting service. The static website host still receives ordinary requests for site assets and normal connection metadata, such as IP address and browser information. After the required application and font assets have loaded, the basic yearbook works without network access.

The only optional external processing is the **AI-written note** described below. User-initiated navigation to export-help links or GitHub also opens those services normally. Downloading a yearbook does not publish it; sharing a downloaded image is your choice.

Language/motion/timezone preferences may be stored in localStorage. A key is persisted only when you explicitly save it on this device. Browser storage is not encrypted secret storage. Other code hosted on the same origin can access it: separate project paths on `master-626.github.io` do not create separate storage origins.

**Clear imported data** clears local imports, analysis, notes, and prepared downloads. **Forget key** removes the saved key and active credentials and aborts a pending browser request; it does not revoke the key with its provider or undo a request already received. **Reset everything** clears this app's own stored preferences as well.

## How to get your export

Provider interfaces and export layouts can change. The linked official instructions take precedence over screenshots or old menu names.

### ChatGPT

1. Open Settings → Data Controls → Export data in your account, where export is available.
2. Download the export when it is ready.
3. Choose the ZIP in Prompt Yearbook, or extract it locally and select `conversations.json`. Larger exports may contain numbered conversation JSON parts; select them together.

[Official export instructions](https://help.openai.com/en/articles/7260999-how-do-i-export-my-chatgpt-history-and-data) · [Official guidance mentioning numbered conversation files](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts)

### Claude

1. On the web or desktop app, open Settings → Privacy → Export data, where available for your account.
2. Download the supplied archive.
3. Choose its ZIP or the conversation JSON file in Prompt Yearbook.

The importer recognizes conversation arrays with `uuid` and `chat_messages`. Model names are often unavailable and are not guessed. Account/profile files, saved recaps, and attachment contents are ignored.

[Official export instructions](https://support.claude.com/en/articles/9450526-export-your-claude-data)

### Gemini

1. Open [Google Takeout](https://takeout.google.com/) and deselect unrelated products.
2. Select **My Activity**, then **Gemini Apps** in its product selection. The separate **Gemini** selection may contain Gems rather than the chat activity needed here.
3. Prefer JSON where the export offers that choice. Download the archive and choose its ZIP or the relevant My Activity JSON/HTML file.

The v1 activity adapter supports tested prompt-activity records and English HTML layouts/action labels. Unknown localized action labels/layouts are reported rather than guessed. UI translations do not imply compatibility with every localized export format.

Gemini activity may contain prompts without reliable conversation IDs. Those prompts count toward message/activity totals, but the app labels conversation totals as partial instead of inventing sessions. An activity field named `title` can contain the prompt itself; it is **never** used as a title sample for AI requests.

[Official Takeout instructions](https://support.google.com/gemini/answer/16920332?hl=en)

### Limits and recovery

Files are processed in the browser, so large archives can exceed the device's memory. The importer has explicit caps on input size, expanded content, archive entries, nesting, and record count. Unsupported, encrypted, nested, corrupt, or true spanned archives receive a friendly error. Multiple independent Takeout ZIP parts can be selected together.

If an archive is too large, extract it locally and choose only the relevant conversation JSON parts. Never post your full export to a public issue. Claude Code logs are not supported by v1.

## How statistics are counted

- A **prompt** is one distinct visible user message, including an attachment-only submission, not an assistant response or an estimated token count.
- ChatGPT edited branches are included as distinct preserved user submissions; assistant regenerations do not increase prompt counts.
- Overlapping exports are deduplicated using stable provider-qualified IDs, with a conservative content/time fallback when IDs are missing.
- Year/day/hour values use the selected timezone, not the UI language. Streaks use adjacent calendar dates and handle daylight saving changes.
- Late night means **00:00 inclusive through 05:00 exclusive**; its percentage uses dated user messages only.
- Undated prompts appear only in **All**, contribute to volume/themes, and do not contribute to time-based statistics.
- Conversations count when they contain a selected user message, regardless of the conversation's creation year. Ungrouped prompts are disclosed separately.
- Provider shares count user messages. Model coverage counts observed assistant replies with explicit model metadata; these are different denominators.
- Themes are approximate matches against a small, fixed multilingual vocabulary. Arbitrary names and words are not published as themes or sent to AI.
- No percentile, intelligence score, money saved, time saved, or diagnosis is inferred.

The synthetic demo's 2026 result is **48 prompts, 6 identified conversations, 12 unthreaded Gemini prompts, 8 active days, and a 5-day longest streak**. All contains **53 prompts** and a **7-day streak** spanning December 30, 2025 through January 5, 2026. Tests verify these expected values.

## Optional AI-written note (BYOK)

Use your own API key with OpenAI, OpenRouter, a compatible custom base URL, Anthropic, or Gemini. Enter a model ID supported by your account and the selected endpoint. The app does not fetch a model catalog or test a key automatically.

1. Open **Add an AI-written note**.
2. Choose the provider, enter your model and key, and optionally save the key on this device.
3. Review the displayed destination and exact request data. No titles are selected by default. At most three screened genuine conversation titles can be explicitly selected.
4. Select **Generate note** to authorize one request. Review the response before applying it to the cards.

Only allowlisted aggregate counts, broad fixed theme categories, provider counts, and explicitly selected short titles are sent. Full message bodies, attachments, arbitrary keywords, exact activity dates/hours, source filenames, conversation IDs, and raw model IDs are excluded. Automatic title screening is imperfect; select only information you are comfortable sending.

The API key is sent directly to the chosen endpoint in an authentication header. There is **no project server, proxy, shared developer key, automatic retry, or fallback provider**. API charges and provider data policies apply. OpenRouter may route the request to another model provider. The optional note is an editorial interpretation of prompting patterns, not a personality assessment.

For a custom OpenAI-compatible service, enter its HTTPS API base, for example `https://your-api.example/v1`; the app uses its Chat Completions endpoint. A complete `/chat/completions` endpoint is also accepted. The endpoint must support browser CORS and the request schema. Do not use public CORS proxies or disable browser security.

Some Anthropic organization/workspace settings disallow direct browser requests. Organization-scoped keys may also require a workspace ID. Provider restrictions, invalid keys, response-format errors, or rate limits leave the local signature available. Canceling/forgetting a key cannot undo an already received request or guarantee that it is not billed.

## Images and sharing

Cards export at **1080 × 1920** with an opaque paper background, local fonts, and their final animation state. The complete download contains eight ordered PNGs in one ZIP. A ZIP download is not the same as saving an album into a phone's photo library. If the browser requires another click after preparing a file, use the ready download control.

No account names, source filenames, conversation titles, or arbitrary extracted words appear on exported cards. AI text is labeled on each affected card. Every demo card is labeled as synthetic. Review activity statistics and notes before sharing the images publicly.

## Deploy to GitHub Pages

Vite is configured with `base: '/prompt-yearbook/'`. The app uses hash routes and base-aware assets/workers, so no server rewrites are needed.

1. Create a repository named `prompt-yearbook` and push these files.
2. In Settings → Pages, choose **GitHub Actions** as the source.
3. The included deployment workflow validates the project, builds it, and deploys `dist` on pushes to `main` or manual dispatch.

If you use a different repository name or a dedicated root domain, update the Vite base and public project links accordingly. Never put a key into a `VITE_*` build variable or repository secret for client-side use.

The production build includes a restrictive script/content policy. The local Vite development server removes that meta policy only to permit Vite's development React-refresh preamble; production preview/build retains it. Test privacy and exports against the production build.

## Testing and project structure

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

CI runs `npm ci` followed by lint, type checking, unit tests, and build. Vitest covers import formats, archive handling, local statistics, export formats, language-key parity, and AI payload and response boundaries. Tests mock provider requests.

Browser checks can be run separately after building:

```sh
npx playwright install chromium
npm run test:e2e
```

To use an already installed Chromium executable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its path. Browser checks exercise real workers, sample playback, localization, local import, no unexpected network traffic, and PNG/ZIP downloads. See `VERIFICATION.md` for the checks actually performed on the delivered version and their limits.

[Implementation notes](docs/architecture.md) explain the worker boundaries, counting rules, local persistence, export pipeline, and optional AI request boundary.

- `src/core`, `src/workers`, `src/services`: format adapters, analysis, and worker orchestration.
- `src/cards`, `src/components`, `src/styles`: reader, eight editorial templates, and accessible controls.
- `src/i18n`: five complete locale dictionaries and formatting.
- `src/ai`: allowlisted requests, direct provider adapters, validation, and key controls.
- `src/export`: final-frame rendering, downloads, and ZIP generation.
- `src/demo`: deterministic, fictional source data.

## Contributing and attribution

This project is **AI-assisted**. Source, counting rules, and tests are available for review; AI assistance does not guarantee correctness. Please report reproducible issues using synthetic or carefully reduced examples. Do not include personal exports, API keys, account IDs, or identifying filenames in issues or pull requests.

Prompt Yearbook is **not affiliated with Anthropic, OpenAI, or Google**, and is not endorsed or sponsored by them. Their product names are descriptive references to supported exports and connections. No vendor logos are included.

Code is licensed under the [MIT License](LICENSE), copyright **Prompt Yearbook contributors**. Third-party packages and fonts retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## 中文简介

Prompt Yearbook 是一款免费开源的 AI 聊天年鉴工具。导入 ChatGPT、Claude 或受支持的 Gemini 活动导出文件，即可生成 8 张竖版卡片，下载单张 PNG 或整套 ZIP。也可点击 **看看示例** 查看虚构数据。

导入与统计在浏览器中完成，基础功能无需账号或 API 密钥。使用可选的 AI 评语时，只有在确认后才会向所选服务商发送预览中的汇总统计和主动勾选的简短标题。

选择 **阅读文字版** 查看明细，并在 **时钟** 部分下载每小时提问数 CSV。统计按所选年份、来源和时区汇总，只计入有时间戳的提问。

本地运行需要 Node.js 22+。安装依赖后运行 `npm run dev`，详见[本地运行步骤](#run-locally)。
