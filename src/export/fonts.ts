/** Export only font subsets needed by this card, rather than embedding an entire CJK family. */
const fontData = new Map<string, string>();

export function rangeContainsCodePoint(range: string, codePoint: number): boolean {
  if (!range.trim()) return true;
  return range.split(',').some(part => {
    const match = /^\s*U\+([\dA-F?]+)(?:-([\dA-F]+))?\s*$/iu.exec(part);
    if (!match?.[1]) return true; // A future valid range syntax must not silently lose glyphs.
    const start = parseInt(match[1].replace(/\?/gu, '0'), 16);
    const end = match[2] ? parseInt(match[2], 16) : parseInt(match[1].replace(/\?/gu, 'F'), 16);
    return codePoint >= start && codePoint <= end;
  });
}

function normalizeFamily(family: string): string { return family.trim().replace(/["']/gu, '').toLowerCase(); }

function fontRules(document: Document): CSSFontFaceRule[] {
  const result: CSSFontFaceRule[] = [];
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule.type === CSSRule.FONT_FACE_RULE) result.push(rule as CSSFontFaceRule);
      else if (rule.type === CSSRule.IMPORT_RULE) {
        const sheet = (rule as CSSImportRule).styleSheet;
        if (sheet) visit(sheet.cssRules);
      } else if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);
  return result;
}

async function fontDataUrl(url: string, signal?: AbortSignal): Promise<string> {
  const cached = fontData.get(url);
  if (cached) return cached;
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!response.ok) throw new Error('font_load');
  const blob = await response.blob();
  if (blob.size > 4 * 1024 * 1024) throw new Error('font_size');
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('font_read'));
    reader.onerror = () => reject(new Error('font_read'));
    reader.readAsDataURL(blob);
  });
  if (signal?.aborted) throw new Error('aborted');
  fontData.set(url, data);
  return data;
}

export async function embedUsedFonts(node: HTMLElement, signal?: AbortSignal): Promise<string> {
  const document = node.ownerDocument;
  const points = new Set(Array.from(node.textContent ?? '', character => character.codePointAt(0) ?? 0));
  const families = new Set<string>();
  for (const element of [node, ...Array.from(node.querySelectorAll<HTMLElement>('*'))]) {
    getComputedStyle(element).fontFamily.split(',').forEach(family => families.add(normalizeFamily(family)));
  }
  const rules = fontRules(document).filter(rule => families.has(normalizeFamily(rule.style.fontFamily))
    && Array.from(points).some(point => rangeContainsCodePoint(rule.style.getPropertyValue('unicode-range'), point)));
  const embedded: string[] = [];
  for (const rule of rules) {
    if (signal?.aborted) throw new Error('aborted');
    const sources = Array.from(rule.style.getPropertyValue('src').matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gu));
    const source = sources.find(match => match[2]?.includes('.woff2')) ?? sources[0];
    if (!source?.[2]) continue;
    const url = new URL(source[2], rule.parentStyleSheet?.href ?? document.baseURI);
    if (url.origin !== new URL(document.baseURI).origin) throw new Error('font_origin');
    const dataUrl = await fontDataUrl(url.href, signal);
    const css = rule.cssText.replace(/src\s*:[^;]+;/iu, `src: url("${dataUrl}") format("woff2");`);
    embedded.push(css);
  }
  const css = embedded.join('\n');
  if (css.length > 12 * 1024 * 1024) throw new Error('font_size');
  return css;
}
