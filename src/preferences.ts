/** The **Providers** the user can pick, the first being the default. */
export const PROVIDERS = ['giphy', 'klipy'] as const;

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

/** Which **Provider** the extension searches. */
export type ProviderId = (typeof PROVIDERS)[number];

/** A content **Rating**, in GIPHY's terms (other Providers map it to theirs). */
export type Rating = (typeof RATINGS)[number];

/** A query language code, in GIPHY's terms (other Providers map it to theirs). */
export type Locale = (typeof LOCALES)[number];

/** The extension's preferences, as declared in manifest.json. */
export interface Preferences {
  /** The **Provider** to search. Only this one is ever called. */
  readonly provider: ProviderId;
  /**
   * The user's GIPHY API key. Empty until the user sets it. Never log or render it.
   * Named `apiKey`, not `giphyApiKey`, because it predates KLIPY: Asyar stores
   * preferences by name, so a rename would drop every saved GIPHY key.
   */
  readonly apiKey: string;
  /** The user's KLIPY API key. Empty until the user sets it. Never log or render it. */
  readonly klipyApiKey: string;
  readonly rating: Rating;
  readonly locale: Locale;
}

/** The values used when Asyar has not delivered a preference (they match the manifest). */
export const DEFAULT_PREFERENCES: Preferences = {
  provider: 'giphy',
  apiKey: '',
  klipyApiKey: '',
  rating: 'pg-13',
  locale: 'en',
};

function apiKey(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

/**
 * Turns the untyped preference values Asyar delivers into {@link Preferences},
 * replacing anything missing or unexpected with the manifest default.
 */
export function parsePreferences(values: Readonly<Record<string, unknown>>): Preferences {
  return {
    provider: oneOf(PROVIDERS, values['provider'], DEFAULT_PREFERENCES.provider),
    apiKey: apiKey(values['apiKey']),
    klipyApiKey: apiKey(values['klipyApiKey']),
    rating: oneOf(RATINGS, values['rating'], DEFAULT_PREFERENCES.rating),
    locale: oneOf(LOCALES, values['locale'], DEFAULT_PREFERENCES.locale),
  };
}
