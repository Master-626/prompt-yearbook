import { test, expect, type Page, type Download, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import JSZip from 'jszip';
import { chatgptFixture, claudeFixture, geminiFixture, geminiHtmlFixture, chatgptZipFixture, jsonFile, pngDimensions, PRIVATE_CANARY } from './fixtures';

const require = createRequire(import.meta.url);

async function openSample(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Try sample', exact: true }).click();
  await expect(page.getByTestId('story-card')).toBeVisible();
  await expect(page.getByTestId('story-card')).toContainText('48');
}

async function readDownload(download: Download): Promise<Buffer> {
  const path = await download.path();
  expect(path).not.toBeNull();
  return readFile(path!);
}

async function waitLocaleFonts(page: Page, locale: string) {
  const family = ({ 'zh-Hans': 'Noto Sans SC Variable', 'zh-Hant': 'Noto Sans TC Variable', ja: 'Noto Sans JP Variable' } as Record<string, string>)[locale];
  if (family) await page.waitForFunction(name => Array.from(document.fonts).some(font => font.family.replace(/["']/g, '') === name), family);
  await page.evaluate(() => document.fonts.ready);
}

async function downloadFrom(page: Page, button: Locator, errorMessage = 'The images could not be prepared.'): Promise<Download> {
  const result = Promise.race([
    page.waitForEvent('download', { timeout: 45_000 }),
    page.locator('.toast').filter({ hasText: errorMessage }).waitFor({ state: 'visible', timeout: 45_000 }).then(() => { throw new Error('The app reported an image-export failure.'); }),
  ]);
  const [download] = await Promise.all([result, button.click()]);
  return download;
}

async function assertFits(page: Page) {
  const overflows = await page.getByTestId('story-card').locator('[data-fit]').evaluateAll(elements => elements.flatMap(element => {
    const node = element as HTMLElement;
    return node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1
      ? [{ text: node.textContent, width: [node.clientWidth, node.scrollWidth], height: [node.clientHeight, node.scrollHeight] }]
      : [];
  }));
  expect(overflows).toEqual([]);
}

test('sample is local, deterministic, manually paced, and keyboard accessible', async ({ page, context }) => {
  const external: string[] = [];
  const errors: string[] = [];
  context.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await openSample(page);
  await expect(page.getByTestId('story-card')).toContainText('Synthetic demo');
  await expect(page.locator('[data-playback-control]')).toHaveText('Play story');
  await page.locator('.reader-center').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', '1');
  await expect(page.getByTestId('story-card')).toContainText('6');
  await page.keyboard.press('End');
  await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', '7');
  await page.keyboard.press('Home');
  await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', '0');
  await page.getByTestId('text-view').click();
  await expect(page.getByTestId('summary-total')).toHaveText('48');
  await page.getByTestId('period-picker').selectOption('all');
  await expect(page.getByTestId('summary-total')).toHaveText('53');
  await expect(page.locator('.summary-metrics')).toContainText('7 days');
  await page.getByTestId('period-picker').selectOption('2025');
  await expect(page.getByTestId('summary-total')).toHaveText('5');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download hourly counts (CSV)' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('prompt-yearbook-2025-hourly-demo.csv');
  const [header, ...rows] = (await readDownload(download)).toString('utf8').trimEnd().split('\r\n');
  expect(header).toBe('hour,prompts');
  expect(rows).toEqual(Array.from({ length: 24 }, (_, hour) => `${hour},${hour === 9 ? 3 : [0, 13].includes(hour) ? 1 : 0}`));
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('all provider JSON adapters run through real workers and deduplicate repeated files', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('import-input').setInputFiles([
    jsonFile('synthetic-chatgpt.json', chatgptFixture),
    jsonFile('synthetic-chatgpt-copy.json', chatgptFixture),
    jsonFile('synthetic-claude.json', claudeFixture),
    jsonFile('MyActivity.json', geminiFixture),
  ]);
  await expect(page.getByRole('button', { name: 'Open my yearbook', exact: true })).toBeEnabled();
  await expect(page.locator('.source-list > li')).toHaveCount(3);
  await expect(page.locator('.coverage-note')).toContainText('2 prompts have no stable conversation ID.');
  await page.getByRole('button', { name: 'Open my yearbook', exact: true }).click();
  await page.getByTestId('text-view').click();
  await expect(page.getByTestId('summary-total')).toHaveText('7');
  await expect(page.locator('.summary-metrics')).toContainText('Identified conversations');
  await expect(page.locator('body')).not.toContainText(PRIVATE_CANARY);
});

test('ZIP and Gemini HTML import safely, without executing imported resources', async ({ page, context }) => {
  const external: string[] = [];
  context.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()); });
  await page.goto('./');
  await page.getByTestId('import-input').setInputFiles([
    { name: 'synthetic-chatgpt.zip', mimeType: 'application/zip', buffer: await chatgptZipFixture() },
    { name: 'MyActivity.html', mimeType: 'text/html', buffer: Buffer.from(geminiHtmlFixture) },
  ]);
  await expect(page.getByRole('button', { name: 'Open my yearbook', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Open my yearbook', exact: true }).click();
  await page.getByTestId('text-view').click();
  await expect(page.getByTestId('summary-total')).toHaveText('4');
  expect(await page.evaluate(() => 'SYNTHETIC_IMPORT_EXECUTED' in window)).toBe(false);
  expect(external).toEqual([]);
});

test('unknown later imports give a friendly error and preserve the existing report', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('import-input').setInputFiles(jsonFile('unsupported.json', { message: 'This is unrelated JSON.' }));
  await expect(page.locator('.import-errors')).toContainText('This format is not supported.');
  await expect(page.getByRole('button', { name: 'Open my yearbook', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Open my yearbook', exact: true }).click();
  await expect(page.getByTestId('story-card')).toContainText('48');
});

test('reduced motion disables autoplay and all five locales fit all eight cards', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSample(page);
  await expect(page.locator('.app')).toHaveClass(/reduced-motion/);
  await expect(page.locator('[data-playback-control]')).toHaveCount(0);
  for (const locale of ['en', 'zh-Hans', 'zh-Hant', 'ja', 'es']) {
    await page.getByTestId('locale-picker').selectOption(locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await waitLocaleFonts(page, locale);
    await page.locator('.reader-center').focus();
    await page.keyboard.press('Home');
    for (let index = 0; index < 8; index += 1) {
      await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', String(index));
      await assertFits(page);
      if (index < 7) await page.getByTestId('next-card').click();
    }
  }
});

test('exports one real PNG and exactly eight full-size PNGs in one ZIP', async ({ page }) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSample(page);
  const png = await downloadFrom(page, page.getByRole('button', { name: 'Download this card', exact: true }));
  await png.saveAs(test.info().outputPath('downloaded-cover.png'));
  expect(png.suggestedFilename()).toMatch(/01-cover\.png$/);
  expect(pngDimensions(await readDownload(png))).toEqual({ width: 1080, height: 1920 });
  const download = await downloadFrom(page, page.getByRole('button', { name: 'Download 8 PNGs (.zip)', exact: true }));
  await download.saveAs(test.info().outputPath('downloaded-yearbook.zip'));
  expect(download.suggestedFilename()).toBe('prompt-yearbook-2026-en-demo.zip');
  const archive = await JSZip.loadAsync(await readDownload(download), { checkCRC32: true });
  const names = Object.keys(archive.files).sort();
  expect(names).toEqual(['01-cover.png', '02-volume.png', '03-clock.png', '04-streak.png', '05-themes.png', '06-tools.png', '07-signature.png', '08-colophon.png']);
  for (const name of names) expect(pngDimensions(await archive.file(name)!.async('nodebuffer'))).toEqual({ width: 1080, height: 1920 });
});

test('CJK PNG export embeds usable local fonts', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSample(page);
  await page.getByTestId('locale-picker').selectOption('zh-Hans');
  await waitLocaleFonts(page, 'zh-Hans');
  await assertFits(page);
  const png = await downloadFrom(page, page.getByRole('button', { name: '下载这一页', exact: true }), '未能生成图片');
  await png.saveAs(test.info().outputPath('downloaded-chinese-cover.png'));
  const bytes = await readDownload(png);
  expect(pngDimensions(bytes)).toEqual({ width: 1080, height: 1920 });
  expect(bytes.byteLength).toBeGreaterThan(25_000);
});

test('BYOK sends once only after explicit Generate and Forget removes its saved key', async ({ page }) => {
  const posted: { body: Record<string, unknown>; authorization: string | undefined }[] = [];
  const note = {
    headline: 'The thoughtful maker', note: 'Your questions made room for experiments, careful revisions, and small discoveries.',
    comments: { volume: 'Every question kept the conversation growing.', rhythm: 'You found your own rhythm.', themes: 'You returned to ideas you could build.' },
  };
  await page.route('https://api.openai.com/v1/chat/completions', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST' } });
      return;
    }
    posted.push({ body: route.request().postDataJSON() as Record<string, unknown>, authorization: route.request().headers().authorization });
    await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(note) } }] }) });
  });
  await openSample(page);
  await page.getByRole('button', { name: 'Add an AI-written note', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Model ID', { exact: true }).fill('gpt-4o');
  await dialog.getByLabel('Your API key', { exact: true }).fill('synthetic-not-a-real-api-key');
  await dialog.getByRole('button', { name: 'Save key on this device', exact: true }).click();
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('synthetic-not-a-real-api-key')))).toBe(true);
  expect(posted).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Generate note', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Preview your AI-written note' })).toBeVisible();
  expect(posted).toHaveLength(1);
  const messages = posted[0]!.body.messages as { role: string; content: string }[];
  const payload = JSON.parse(messages.find(message => message.role === 'user')!.content) as { approved_titles: string[] };
  expect(payload.approved_titles).toEqual([]);
  expect(JSON.stringify(payload)).not.toContain(PRIVATE_CANARY);
  expect(JSON.stringify(payload)).not.toMatch(/titleCandidates|conversationId|dailyCounts|hourCounts|source-/);
  expect(posted[0]!.authorization).toBe('Bearer synthetic-not-a-real-api-key');
  await dialog.getByRole('button', { name: 'Use this note', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.locator('.reader-center').focus();
  await page.keyboard.press('Home');
  for (let index = 0; index < 6; index += 1) await page.getByTestId('next-card').click();
  await expect(page.getByTestId('story-card')).toContainText(note.headline);
  await expect(page.getByTestId('story-card')).toContainText('AI-written');
  await page.getByRole('button', { name: 'Add an AI-written note', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Forget key', exact: true }).click();
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('synthetic-not-a-real-api-key')))).toBe(false);
  await expect(page.getByRole('dialog').getByLabel('Your API key', { exact: true })).toHaveValue('');
  expect(posted).toHaveLength(1);
  await page.keyboard.press('Escape');
  await page.getByTestId('period-picker').selectOption('2025');
  await expect(page.getByTestId('story-card')).not.toContainText(note.headline);
  await expect(page.getByTestId('story-card')).toContainText('Local summary');
});

test('explicit playback advances after eight seconds and manual navigation pauses it', async ({ page }) => {
  await openSample(page);
  await page.clock.install();
  await page.locator('[data-playback-control]').click();
  await expect(page.locator('[data-playback-control]')).toHaveText('Pause story');
  await page.clock.fastForward(8_001);
  await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', '1');
  await page.getByTestId('next-card').click();
  await expect(page.locator('[data-playback-control]')).toHaveText('Play story');
  await page.clock.fastForward(20_000);
  await expect(page.getByTestId('story-card').locator('[data-card-index]')).toHaveAttribute('data-card-index', '2');
});

test('clearing imported data cancels a pending export and drops its hidden snapshot', async ({ page }) => {
  await openSample(page);
  let release: () => void = () => undefined;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\.(?:woff2?|ttf)(?:\?|$)/, async route => { await blocked; await route.continue().catch(() => undefined); });
  const downloads: string[] = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.getByRole('button', { name: 'Download 8 PNGs (.zip)', exact: true }).click();
  await expect(page.locator('.export-status')).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear imported data', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Try sample', exact: true })).toBeVisible();
  await expect(page.locator('.export-stage')).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Imported data cleared.');
  release();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.locator('.toast')).toContainText('Imported data cleared.');
  expect(downloads).toEqual([]);
});

test('mobile reader stays inside viewport and exposes its controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSample(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const card = await page.getByTestId('story-card').boundingBox();
  expect(card).not.toBeNull();
  expect(card!.width).toBeLessThanOrEqual(390);
  await expect(page.getByTestId('next-card')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download 8 PNGs (.zip)', exact: true })).toBeVisible();
  await assertFits(page);
});

test('landing and story have no serious or critical automated accessibility violations', async ({ page }) => {
  const axe = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
  await page.route('**/__test-axe.js', route => route.fulfill({ contentType: 'text/javascript', body: axe }));
  await page.goto('./');
  await page.addScriptTag({ url: '/prompt-yearbook/__test-axe.js' });
  const inspect = () => page.evaluate(async () => {
    const library = (window as unknown as { axe: { run: (element: Document) => Promise<{ violations: { id: string; impact: string | null; nodes: { html: string }[] }[] }> } }).axe;
    return (await library.run(document)).violations.filter(violation => ['serious', 'critical'].includes(violation.impact ?? '')).map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.html) }));
  });
  expect(await inspect()).toEqual([]);
  await page.getByRole('button', { name: 'Try sample', exact: true }).click();
  await expect(page.getByTestId('story-card')).toBeVisible();
  expect(await inspect()).toEqual([]);
});
