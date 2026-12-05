/**
 * The GIPHY **Provider**: the only module that knows GIPHY's API.
 *
 * API reference: https://developers.giphy.com/docs/api/endpoint
 */
import type { Host, HttpResponse } from './host/host';
import type { Preferences } from './preferences';
import { ProviderError, type Gif, type Provider, type ProviderErrorKind } from './provider';

const API_BASE = 'https://api.giphy.com/v1/gifs';

/** How many GIFs one request asks for (beta keys allow up to 50). */
export const PAGE_SIZE = 24;

/** GIPHY answers 414 to a longer search query. */
export const MAX_QUERY_LENGTH = 50;

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** Maps one GIPHY GIF object, or returns undefined if it lacks what the grid needs. */
function toGif(item: unknown): Gif | undefined {
  const images = field(item, 'images');
  const original = field(images, 'original');
  const id = text(field(item, 'id'));
  // fixed_width_small: a 100 px wide animated GIF, small enough for a grid tile.
  const thumbnailUrl = text(field(field(images, 'fixed_width_small'), 'url'));
  const originalUrl = text(field(original, 'url'));
  if (!id || !thumbnailUrl || !originalUrl) return undefined;
  // GIPHY sends every number as a string.
  const size = text(field(original, 'size')) ?? '';
  return {
    id,
    title: text(field(item, 'title')) || 'Untitled GIF',
    thumbnailUrl,
    originalUrl,
    originalSize: /^\d+$/.test(size) ? Number(size) : undefined,
  };
}

/** Builds the GIPHY {@link Provider}, which reaches GIPHY only through the host. */
export function createGiphyProvider(host: Host): Provider {
  return {
    async trending(preferences: Preferences) {
      // Every request carries the Rating. GIPHY's trending endpoint takes no `lang`,
      // so the locale applies to search only.
      const params = new URLSearchParams({
        api_key: preferences.apiKey,
        limit: String(PAGE_SIZE),
        offset: '0',
        rating: preferences.rating,
      });
      return parseGifs(await get(host, `${API_BASE}/trending?${params.toString()}`));
    },
    async search(query: string, preferences: Preferences) {
      const params = new URLSearchParams({
        api_key: preferences.apiKey,
        q: capQuery(query.trim()),
        limit: String(PAGE_SIZE),
        offset: '0',
        rating: preferences.rating,
        lang: preferences.locale,
      });
      return parseGifs(await get(host, `${API_BASE}/search?${params.toString()}`));
    },
  };
}

/**
 * Cuts a query to {@link MAX_QUERY_LENGTH} UTF-16 units, without splitting
 * a character such as an emoji in half.
 */
function capQuery(query: string): string {
  let capped = '';
  for (const character of query) {
    if (capped.length + character.length > MAX_QUERY_LENGTH) break;
    capped += character;
  }
  return capped;
}

/** GETs a GIPHY API URL and returns the body, or rejects with a {@link ProviderError}. */
async function get(host: Host, url: string): Promise<string> {
  let response: HttpResponse;
  try {
    response = await host.fetchText(url);
  } catch {
    // The original error is dropped on purpose: it may quote the URL, which holds the key.
    throw new ProviderError('offline');
  }
  if (!response.ok) throw new ProviderError(errorKindForStatus(response.status));
  return response.body;
}

function errorKindForStatus(status: number): ProviderErrorKind {
  if (status === 401 || status === 403) return 'invalid-key';
  if (status === 429) return 'rate-limited';
  return 'provider';
}

function parseGifs(body: string): Gif[] {
  let data: unknown;
  try {
    data = field(JSON.parse(body), 'data');
  } catch {
    throw new ProviderError('provider');
  }
  if (!Array.isArray(data)) throw new ProviderError('provider');
  // Keyed by id: the grid needs every id once.
  const gifs = new Map<string, Gif>();
  for (const gif of data.map(toGif)) {
    if (gif && !gifs.has(gif.id)) gifs.set(gif.id, gif);
  }
  return [...gifs.values()];
}
