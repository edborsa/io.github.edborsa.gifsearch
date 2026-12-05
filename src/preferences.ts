/** The **Rating** levels GIPHY accepts, from least to most mature. */
export const RATINGS = ['g', 'pg', 'pg-13', 'r'] as const;

/** The query languages offered in the locale preference (GIPHY `lang` codes). */
export const LOCALES = [
  'en',
  'es',
  'pt',
  'fr',
  'de',
  'it',
  'nl',
  'ja',
  'ko',
  'zh-CN',
  'ru',
] as const;

/** A GIPHY content **Rating**. */
export type Rating = (typeof RATINGS)[number];

/** A GIPHY query language code. */
export type Locale = (typeof LOCALES)[number];

/** The extension's preferences, as declared in manifest.json. */
export interface Preferences {
  /** The user's GIPHY API key. Empty until the user sets it. Never log or render it. */
  readonly apiKey: string;
  readonly rating: Rating;
  readonly locale: Locale;
}

/** The values used when Asyar has not delivered a preference (they match the manifest). */
export const DEFAULT_PREFERENCES: Preferences = { apiKey: '', rating: 'pg-13', locale: 'en' };

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

/**
 * Turns the untyped preference values Asyar delivers into {@link Preferences},
 * replacing anything missing or unexpected with the manifest default.
 */
export function parsePreferences(values: Readonly<Record<string, unknown>>): Preferences {
  const apiKey = values['apiKey'];
  return {
    apiKey: typeof apiKey === 'string' ? apiKey.trim() : DEFAULT_PREFERENCES.apiKey,
    rating: oneOf(RATINGS, values['rating'], DEFAULT_PREFERENCES.rating),
    locale: oneOf(LOCALES, values['locale'], DEFAULT_PREFERENCES.locale),
  };
}
