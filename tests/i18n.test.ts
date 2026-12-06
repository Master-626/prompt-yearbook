import { describe, expect, it } from 'vitest';
import { detectLocale, en, messages, quantity, t } from '../src/i18n';
import { LOCALES } from '../src/types';

describe('five complete locales', () => {
  const keys = Object.keys(en).sort();
  for (const locale of LOCALES) {
    it(`${locale} contains translated copy and preserves substitution tokens`, () => {
      expect(Object.keys(messages[locale]).sort()).toEqual(keys);
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(messages[locale][key].trim().length, `${locale}.${key}`).toBeGreaterThan(0);
        expect(messages[locale][key].match(/\{\w+\}/g)?.sort() ?? [], `${locale}.${key}`).toEqual(en[key].match(/\{\w+\}/g)?.sort() ?? []);
      }
      if (locale !== 'en') expect(messages[locale].privacyIntro).not.toEqual(en.privacyIntro);
    });
  }
  it('detects scripts and follows the browser’s language preference order', () => {
    expect(detectLocale(['zh-Hant-HK'])).toBe('zh-Hant'); expect(detectLocale(['zh-TW'])).toBe('zh-Hant');
    expect(detectLocale(['zh-CN'])).toBe('zh-Hans'); expect(detectLocale(['de-DE', 'ja-JP'])).toBe('ja');
    expect(detectLocale(['es-MX', 'en'])).toBe('es'); expect(detectLocale(['en', 'ja'])).toBe('en'); expect(detectLocale(['fr'])).toBe('en');
  });
  it('formats quantities and keeps user content as plain strings', () => {
    expect(quantity('en', 'prompts', 1)).toBe('1 prompt'); expect(quantity('es', 'days', 2)).toBe('2 días');
    expect(t('en', 'emptyTitle', { period: '<script>' })).toBe('No prompts found for <script>.');
  });
});
