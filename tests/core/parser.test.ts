import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { parseFile } from '../../src/core/parser';
import { AnalysisStore } from '../../src/core/analyzer';
import { parseHtmlTime } from '../../src/core/geminiHtml';
import { PROVIDERS } from '../../src/types';

const options = { salt: 'shared-test-salt', sourceId: 'source-a' };
function jsonFile(value: unknown, name = 'conversations.json'): File { return new File([JSON.stringify(value)], name); }
function node(id: string, text: string, at: number | null = 1_767_225_600, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { parent: null, children: [], message: { id, author: { role: 'user' }, create_time: at, content: { content_type:'text', parts:[text] }, ...extra } };
}

describe('fixture-backed adapters', () => {
  it('counts visible unique user branches without graph recursion or assistant inflation', async () => {
    const parsed = await parseFile(jsonFile([{ id:'c1', title:'Paper birds', current_node:'edit', mapping: {
      first: node('u1','code a bird'), edit: { ...node('u2','story of a bird'), parent:'first', children:['edit'] },
      root: { message:null }, hidden: node('hidden','personal instructions',null,{ metadata:{ is_visually_hidden_from_conversation:true } }),
      reply: node('a1','A reply',1_767_225_660,{ author:{role:'assistant'}, metadata:{model_slug:'gpt-4o'} }),
    } }]), options);
    const users = parsed.records.filter(record => record.role === 'user');
    expect(users.map(record => record.theme)).toEqual(['coding','writing']);
    expect(parsed.records.filter(record => record.role === 'assistant')).toHaveLength(1);
    expect(JSON.stringify(parsed.records)).not.toContain('code a bird');
    expect(parsed.records[0]?.at).toBe(1_767_225_600_000);
  });

  it('does not count custom-instruction content disguised with user role', async () => {
    const parsed = await parseFile(jsonFile([{ id:'c1', mapping:{ context: node('ctx','',null,{content:{content_type:'user_editable_context', user_instructions:'secret'}}), image:node('image','',null,{content:{content_type:'multimodal_text',parts:[{image_asset_pointer:'private'}]}}) } }]), options);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]?.readable).toBe(false);
  });

  it('Claude prefers typed text once and does not invent models', async () => {
    const parsed = await parseFile(jsonFile([{ uuid:'c', name:'Paper workshop', chat_messages:[
      { uuid:'u', sender:'human', created_at:'2026-01-01T00:00:00Z', text:'code code', content:[{type:'text',text:'story a bird'},{type:'thinking',thinking:'code'}] },
      { uuid:'a', sender:'assistant', created_at:'2026-01-01T00:01:00Z', text:'reply' },
    ] }]), options);
    expect(parsed.report.provider).toBe('claude');
    expect(parsed.records[0]?.theme).toBe('writing');
    expect(parsed.records[0]?.terms).toEqual(['story']);
    expect(parsed.records[1]?.model).toBeNull();
  });

  it('skips Claude messages whose sender is not a supported string', async () => {
    const parsed = await parseFile(jsonFile([{ uuid: 'thread', chat_messages: [
      { uuid: 'prompt', sender: 'human', text: 'code' },
      { uuid: 'malformed', sender: ['human'], text: 'story', model: 'claude-sonnet-4' },
      { uuid: 'reply', sender: 'assistant', text: 'reply' },
    ] }]), options);
    expect(parsed.records.map(record => record.role)).toEqual(['user', 'assistant']);
    expect(parsed.report.skipped).toBe(1);
  });

  it('Gemini counts prompt events conservatively and never samples activity titles', async () => {
    const parsed = await parseFile(jsonFile([
      { header:'Gemini Apps', title:'Prompted explain stars', time:'2026-01-01T04:59:00Z', titleUrl:'https://gemini.google.com/app/', safeHtmlItem:[{html:'response'}] },
      { header:'Gemini Apps', title:'Prompted code stars', time:'2026-01-01T05:00:00Z', titleUrl:'https://gemini.google.com/app/thread1' },
      { header:'Gemini Apps', title:'Visited Gemini', time:'2026-01-01T05:00:00Z' },
      { header:'Search', title:'Searched for code', time:'2026-01-01T05:00:00Z' },
    ], 'MyActivity.json'), options);
    const store = new AnalysisStore(); store.addSource(parsed);
    const summary = store.summarize({period:'2026',timeZone:'UTC',providers:[...PROVIDERS]});
    expect(summary.userMessages).toBe(2);
    expect(summary.knownConversations).toBe(1);
    expect(summary.unthreadedUserMessages).toBe(1);
    expect(summary.lateNightMessages).toBe(1);
    expect(summary.titleCandidates).toEqual([]);
    expect(summary.observedAssistantMessages).toBe(0);
    expect(parsed.report.skipped).toBe(2);
  });

  it('HTML parsing never loads resources and reports ambiguous dates as undated', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const html = '<html><img src="https://example.invalid/tracker"><script>fetch("https://example.invalid/")</script><div class="outer-cell"><div class="header-cell"><p>Gemini Apps<br></p></div><div class="content-cell">Prompted explain a rainbow<br>Jan 1, 2026, 4:59:00 AM UTC<br><p>Response is not a prompt.</p></div></div><div class="outer-cell"><div class="header-cell">Gemini Apps</div><div class="content-cell">Prompted story a kite<br>Jan 2, 2026, 1:00 PM CST</div></div></html>';
    const parsed = await parseFile(new File([html],'MyActivity.html'), options);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0]?.at).toBe(Date.parse('2026-01-01T04:59:00Z'));
    expect(parsed.records[1]?.at).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(parseHtmlTime('February 30, 2026, 4:00 AM UTC')).toBeNull();
    expect(parseHtmlTime('Jan 1, 2026, 4:59 AM +02:00')).toBe(Date.parse('2026-01-01T02:59:00Z'));
  });

  it('uses the Gemini prompt date even when response text contains a time element', async () => {
    const html = '<div class="outer-cell"><div class="header-cell">Gemini Apps</div><div>Prompted code<br>Jan 1, 2026, 4:59 AM UTC<br><time datetime="2025-12-31T23:00:00Z">Earlier event</time></div></div>';
    const parsed = await parseFile(new File([html], 'MyActivity.html'), options);
    expect(parsed.records[0]?.at).toBe(Date.parse('2026-01-01T04:59:00Z'));
  });

  it('accepts a Gemini prompt timestamp from a datetime attribute', async () => {
    const html = '<div class="outer-cell"><div class="header-cell">Gemini Apps</div><div>Prompted code<br><time datetime="2026-01-02T00:30:00+01:00">Activity date</time><br>response text</div></div>';
    const parsed = await parseFile(new File([html], 'MyActivity.html'), options);
    expect(parsed.records[0]?.at).toBe(Date.parse('2026-01-01T23:30:00Z'));
    expect(parsed.records[0]?.terms).toEqual(['code']);
  });

  it('accepts numbered conversation members while ignoring assets and profiles', async () => {
    const zip = new JSZip();
    zip.file('nested/conversations-000.json', JSON.stringify([{id:'one',mapping:{u:node('u1','code')}}]));
    zip.file('nested/conversations-001.json', JSON.stringify([{id:'two',mapping:{u:node('u2','story')}}]));
    zip.file('profile.json','{"private":"should not be parsed"}'); zip.file('picture.png','not needed');
    const bytes = await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
    const parsed = await parseFile(new File([bytes],'export.zip'), options);
    expect(parsed.records).toHaveLength(2);
  });

  it('rejects unknown, truncated, deeply nested and unsafe archives with safe codes', async () => {
    await expect(parseFile(jsonFile({foo:'bar'}),options)).rejects.toMatchObject({code:'UNKNOWN_FILE'});
    await expect(parseFile(new File(['[{'],'conversations.json'),options)).rejects.toMatchObject({code:'CORRUPT_JSON'});
    await expect(parseFile(new File(['['.repeat(65)+']'.repeat(65)],'data.json'),options)).rejects.toMatchObject({code:'NESTING_LIMIT'});
    const zip = new JSZip(); zip.file('../conversations.json','[]');
    await expect(parseFile(new File([await zip.generateAsync({type:'uint8array'})],'export.zip'),options)).rejects.toMatchObject({code:'UNSAFE_ARCHIVE_PATH'});
  });

  it('preflights falsely advertised oversized entries and rejects nested archives', async () => {
    const zip = new JSZip(); zip.file('conversations.json','[]');
    const bytes = await zip.generateAsync({type:'uint8array'});
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for (let offset = 0; offset < bytes.length - 46; offset += 1) {
      if (view.getUint32(offset,true) === 0x02014b50) { view.setUint32(offset+24,51*1024*1024,true); break; }
    }
    await expect(parseFile(new File([bytes],'export.zip'),options)).rejects.toMatchObject({code:'FILE_TOO_LARGE'});
    const nested = new JSZip(); nested.file('another.zip','not opened');
    await expect(parseFile(new File([await nested.generateAsync({type:'uint8array'})],'export.zip'),options)).rejects.toMatchObject({code:'NESTED_ARCHIVE'});
  });

  it('requires a Gemini header in HTML and keeps multiline prompt text before the date', async () => {
    await expect(parseFile(new File(['<div class="outer-cell"><div class="header-cell">Search</div><div>Prompted code</div></div>'],'activity.html'),options)).rejects.toMatchObject({code:'UNKNOWN_FILE'});
    const html = '<div class="outer-cell"><div class="header-cell">Gemini Apps</div><div class="content-cell">Prompted code<br>story<br>Jan 1, 2026, 12:00 PM UTC<br>explain is only response text</div></div>';
    const parsed = await parseFile(new File([html],'My Activity.html'),options);
    expect(parsed.records[0]?.terms).toEqual(['code','story']);
    const zip = new JSZip(); zip.file('Takeout/My Activity/Gemini Apps/My Activity.html',html);
    expect((await parseFile(new File([await zip.generateAsync({type:'uint8array'})],'takeout.zip'),options)).records).toHaveLength(1);
  });

  it('rejects oversized raw text after a prefix read without loading the full body', async () => {
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(0));
    const file = { name:'conversations.json', size:51*1024*1024, arrayBuffer, slice:() => new Blob(['[{}]']) };
    await expect(parseFile(file,options)).rejects.toMatchObject({code:'FILE_TOO_LARGE'});
    expect(arrayBuffer).not.toHaveBeenCalled();
  });
});
