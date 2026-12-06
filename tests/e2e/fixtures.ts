import JSZip from 'jszip';

/** Fabricated records only. These are never sent to a real provider. */
export const PRIVATE_CANARY = 'SYNTHETIC_PRIVATE_BODY_DO_NOT_SEND';
const seconds = (date: string) => Date.parse(date) / 1000;

export const chatgptFixture = [{
  id: 'synthetic-gpt-thread', title: 'Synthetic paper project',
  create_time: seconds('2026-01-01T00:20:00Z'), update_time: seconds('2026-01-03T10:00:00Z'),
  current_node: 'a',
  mapping: {
    root: { id: 'root', parent: null, children: ['u', 'edited', 'attachment'], message: null },
    u: { id: 'u', parent: 'root', children: ['a'], message: { id: 'synthetic-user-a', author: { role: 'user' }, create_time: seconds('2026-01-01T00:20:00Z'), content: { content_type: 'text', parts: [`code a pretend machine ${PRIVATE_CANARY}`] }, metadata: {} } },
    edited: { id: 'edited', parent: 'root', children: [], message: { id: 'synthetic-user-edited', author: { role: 'user' }, create_time: seconds('2026-01-02T10:00:00Z'), content: { content_type: 'text', parts: ['code another pretend machine'] }, metadata: {} } },
    attachment: { id: 'attachment', parent: 'root', children: [], message: { id: 'synthetic-user-attachment', author: { role: 'user' }, create_time: seconds('2026-01-03T10:00:00Z'), content: { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'synthetic://never-fetched' }] }, metadata: {} } },
    a: { id: 'a', parent: 'u', children: [], message: { id: 'synthetic-assistant', author: { role: 'assistant' }, create_time: seconds('2026-01-01T00:21:00Z'), recipient: 'all', content: { content_type: 'text', parts: ['A fictional answer.'] }, metadata: { model_slug: 'gpt-4o' } } },
  },
}];

export const claudeFixture = [{
  uuid: 'synthetic-claude-thread', name: 'Synthetic moon garden', created_at: '2026-01-03T09:00:00Z', updated_at: '2026-01-04T09:00:00Z',
  chat_messages: [
    { uuid: 'synthetic-human-one', sender: 'human', created_at: '2026-01-03T09:00:00Z', text: `story about a moon garden ${PRIVATE_CANARY}`, content: [{ type: 'text', text: `story about a moon garden ${PRIVATE_CANARY}` }] },
    { uuid: 'synthetic-claude-answer', sender: 'assistant', created_at: '2026-01-03T09:01:00Z', content: [{ type: 'text', text: 'A fictional answer.' }] },
    { uuid: 'synthetic-human-two', sender: 'human', created_at: '2026-01-04T09:00:00Z', content: [{ type: 'text', text: 'story about a cloud orchard' }] },
  ],
}];

export const geminiFixture = [
  { header: 'Gemini Apps', products: ['Gemini Apps'], title: `Prompted explain a fictional rainbow ${PRIVATE_CANARY}`, time: '2026-01-05T11:00:00Z' },
  { header: 'Gemini Apps', products: ['Gemini Apps'], title: 'Prompted explain a fictional prism', time: '2026-01-06T11:00:00Z' },
];

export const geminiHtmlFixture = `<!doctype html><html><head><title>Synthetic Takeout fixture</title></head><body>
<div class="outer-cell"><div class="header-cell">Gemini Apps</div><div class="content-cell">Prompted <a href="https://gemini.google.com/app/synthetic-thread">explain a pretend planet</a><br>Apr 1, 2026, 9:00:00 AM UTC<br>Response omitted</div></div>
<script>window.SYNTHETIC_IMPORT_EXECUTED = true</script><img src="https://never-fetch.invalid/imported-image.png">
</body></html>`;

export function jsonFile(name: string, content: unknown) {
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) };
}

export async function chatgptZipFixture(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('conversations-000.json', JSON.stringify(chatgptFixture));
  zip.file('ignored-profile.json', '{"synthetic_account":"not needed"}');
  zip.file('media/ignored.txt', 'Synthetic unused attachment.');
  return zip.generateAsync({ type: 'nodebuffer' });
}

export function pngDimensions(bytes: Buffer): { width: number; height: number } {
  if (!bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('Download was not a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
