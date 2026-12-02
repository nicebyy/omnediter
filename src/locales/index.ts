import { ko } from './ko';
import { en } from './en';
import type { LanguageCode } from '../types/document';

type DeepStringify<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]>;
};

export type LocaleDictionary = DeepStringify<typeof ko>;

const dictionaries: Record<LanguageCode, LocaleDictionary> = {
  ko,
  en,
};

type NestedKeyOf<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : NestedKeyOf<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type TranslationKey = NestedKeyOf<LocaleDictionary>;

/**
 * Resolve a dot-separated translation key with optional parameter interpolation.
 * Falls back to Korean ('ko') if a key is missing in the active language.
 */
export function translate(
  lang: LanguageCode,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = dictionaries[lang] ?? dictionaries.ko;
  const fallback = dictionaries.ko;

  const resolve = (obj: unknown, path: string): string | undefined => {
    const parts = path.split('.');
    let cur: unknown = obj;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = (cur as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  };

  let text = resolve(dict, key) ?? resolve(fallback, key) ?? key;

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }

  return text;
}
