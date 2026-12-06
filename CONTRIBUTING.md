# Contributing

Use Node.js 22+ and `npm ci`. Run `npm run lint`, `npm test`, and `npm run build` before submitting a change. For layout/export changes, also run the browser suite and inspect all five languages at phone width.

## Privacy-preserving fixtures

Use fictional conversations and synthetic credentials only. Do not attach real exports to issues, commit API keys, or include private account IDs, filenames, project names, or document bodies in snapshots. Reproduce a format bug with the smallest structurally faithful synthetic fixture.

Each new export variant needs recognition tests and missing-field tests. Do not guess conversation IDs or user activity from unrelated records. Do not weaken unknown-file handling to make a fixture pass.

Changes to AI transmission must update the explicit payload schema, request preview, privacy copy, and tests asserting what is excluded. Do not add analytics, remote asset URLs, proxies, silent retries, or model discovery calls.

Keep locale dictionaries structurally identical. Translate complete messages and preserve interpolation tokens. Use the same metrics and final-state card component for screen and image export.
