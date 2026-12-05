/**
 * The KLIPY **Provider**: the only module that knows KLIPY's API.
 *
 * API reference: https://docs.klipy.com/gifs-api/gifs-search-api.md and
 * https://docs.klipy.com/gifs-api/gifs-trending-api.md. Terms: https://klipy.com/support/api-terms.
 *
 * Requests never carry a `customer_id` or ad parameters, so KLIPY returns no ads.
 * KLIPY forbids filtering or reordering its results, so every GIF it returns is
 * kept, in order, except one the grid can't show (no id, Thumbnail or Original).
 */
import type { Host } from './host/host';
import type { Locale, Preferences, Rating } from './preferences';
import { ProviderError, type Gif, type Provider, type ProviderErrorKind } from './provider';
import { field, getText, text, uniqueGifs } from './providerSupport';

const API_BASE = 'https://api.klipy.com/api/v1';

/** How many GIFs one request asks for (KLIPY's default page size). */
export const PAGE_SIZE = 24;

/**
 * KLIPY's `content_filter` for each **Rating** (docs.klipy.com/content-filtering):
 * high allows G, medium up to PG, low up to PG-13, off everything up to R (no nudity).
 */
const CONTENT_FILTERS: Record<Rating, string> = {
  g: 'high',
  pg: 'medium',
  'pg-13': 'low',
  r: 'off',
};

/**
 * KLIPY's `locale` for each query language. KLIPY takes a country-style code;
 * these are the codes its feeds responded to when tested live (2026-12-05).
 */
const KLIPY_LOCALES: Record<Locale, string> = {
  en: 'us',
  es: 'es',
  pt: 'pt',
  fr: 'fr',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ja: 'jp',
  ko: 'ko',
  'zh-CN': 'cn',
  ru: 'ru',
};

/**
 * Prefixed to every KLIPY id, so a KLIPY GIF never shares a copy file name
 * (/tmp/asyar-gif-<id>.gif) with a GIPHY GIF whose id happens to match.
 */
const ID_PREFIX = 'klipy-';

/** Builds the KLIPY {@link Provider}, which reaches KLIPY only through the host. */
export function createKlipyProvider(host: Host): Provider {
  return {
    name: 'KLIPY',
    // KLIPY's terms require "Search KLIPY" as the search placeholder, which Asyar
    // can't set, so the view shows it as a heading instead, plus the footer mark.
    attribution: { footer: 'Powered by KLIPY', heading: 'Search KLIPY' },
    trending: (preferences: Preferences) => load(host, 'trending', {}, preferences),
    search: (query: string, preferences: Preferences) =>
      load(host, 'search', { q: query.trim() }, preferences),
  };
}

async function load(
  host: Host,
  endpoint: 'trending' | 'search',
  extra: Readonly<Record<string, string>>,
  preferences: Preferences,
): Promise<Gif[]> {
  if (!preferences.klipyApiKey) throw new ProviderError('missing-key');
  const params = new URLSearchParams({
    ...extra,
    page: '1',
    per_page: String(PAGE_SIZE),
    locale: KLIPY_LOCALES[preferences.locale],
    content_filter: CONTENT_FILTERS[preferences.rating],
  });
  // The key is a path segment. It never appears in an error: getText drops the
  // transport error, and every ProviderError message is fixed.
  const key = encodeURIComponent(preferences.klipyApiKey);
  const response = await getText(host, `${API_BASE}/${key}/gifs/${endpoint}?${params.toString()}`);
  const body = parse(response.body);
  if (!response.ok) throw new ProviderError(errorKindFor(response.status, body));
  if (field(body, 'result') !== true) throw new ProviderError('provider');
  const items = field(field(body, 'data'), 'data');
  if (!Array.isArray(items)) throw new ProviderError('provider');
  return uniqueGifs(items.map(toGif));
}

/**
 * Parses a KLIPY body, or returns undefined if it isn't JSON.
 *
 * KLIPY sends ids as JSON numbers of 16 digits, just under 2^53. JSON.parse would
 * silently round a bigger one, so every `"id": <integer>` is quoted first and read
 * as a string. The pattern can't match inside a JSON string: there, the quote
 * after `id` would be escaped.
 */
function parse(body: string): unknown {
  try {
    return JSON.parse(body.replace(/"id"\s*:\s*(\d+)(?=\s*[,}\]])/g, '"id":"$1"'));
  } catch {
    return undefined;
  }
}

function errorKindFor(status: number, body: unknown): ProviderErrorKind {
  // KLIPY answers a rejected key with 404 and {"result":false,...}.
  if (status === 404 && field(body, 'result') === false) return 'invalid-key';
  if (status === 401 || status === 403) return 'invalid-key';
  if (status === 429) return 'rate-limited';
  return 'provider';
}

/** The `size` of a rendition, if it is a whole number of bytes. */
function size(value: unknown): number | undefined {
  return Number.isSafeInteger(value) ? (value as number) : undefined;
}

/** Maps one KLIPY GIF object, or returns undefined if it lacks what the grid needs. */
function toGif(item: unknown): Gif | undefined {
  const files = field(item, 'file');
  // xs: about 90 px tall, the closest to a grid tile. hd: the full-size GIF.
  const thumbnailUrl = text(field(field(field(files, 'xs'), 'gif'), 'url'));
  const original = field(field(files, 'hd'), 'gif');
  const originalUrl = text(field(original, 'url'));
  const id = text(field(item, 'id'));
  if (!id || !thumbnailUrl || !originalUrl) return undefined;
  return {
    id: `${ID_PREFIX}${id}`,
    title: text(field(item, 'title')) || 'Untitled GIF',
    thumbnailUrl,
    originalUrl,
    originalSize: size(field(original, 'size')),
  };
}
