import type { Locale } from './types';

const pending = new Map<Locale, Promise<unknown>>();
export async function loadLocaleFonts(locale: Locale): Promise<void> {
  if (!pending.has(locale)) {
    const promise = locale === 'zh-Hans' ? import('@fontsource-variable/noto-sans-sc/index.css')
      : locale === 'zh-Hant' ? import('@fontsource-variable/noto-sans-tc/index.css')
      : locale === 'ja' ? import('@fontsource-variable/noto-sans-jp/index.css')
      : Promise.resolve();
    pending.set(locale, promise);
  }
  await pending.get(locale);
  await document.fonts.ready;
}
