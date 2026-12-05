/**
 * The GIPHY **Provider**: the only module that knows GIPHY's API.
 *
 * API reference: https://developers.giphy.com/docs/api/endpoint
 */
import type { Host } from './host/host';
import type { Preferences } from './preferences';
import { ProviderError, type Gif, type Provider } from './provider';
import {
  PAGE_SIZE,
  errorKindForStatus,
  field,
  getText,
  gifTitle,
  requireKey,
  text,
  uniqueGifs,
} from './providerSupport';

const API_BASE = 'https://api.giphy.com/v1/gifs';

/** GIPHY answers 414 to a longer search query. */
export const MAX_QUERY_LENGTH = 50;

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
    title: gifTitle(field(item, 'title')),
    thumbnailUrl,
    originalUrl,
    originalSize: /^\d+$/.test(size) ? Number(size) : undefined,
  };
}

/** Builds the GIPHY {@link Provider}, which reaches GIPHY only through the host. */
export function createGiphyProvider(host: Host): Provider {
  return {
    name: 'GIPHY',
    // GIPHY's terms require the "Powered by GIPHY" mark.
    attribution: { footer: 'Powered by GIPHY', heading: undefined },
    async trending(preferences: Preferences) {
      // Every request carries the Rating. GIPHY's trending endpoint takes no `lang`,
      // so the locale applies to search only.
      const params = new URLSearchParams({
        api_key: requireKey(preferences.apiKey),
        limit: String(PAGE_SIZE),
        offset: '0',
        rating: preferences.rating,
      });
      return parseGifs(await get(host, `${API_BASE}/trending?${params.toString()}`));
    },
    async search(query: string, preferences: Preferences) {
      const params = new URLSearchParams({
        api_key: requireKey(preferences.apiKey),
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
  const response = await getText(host, url);
  if (!response.ok) throw new ProviderError(errorKindForStatus(response.status));
  return response.body;
}

function parseGifs(body: string): Gif[] {
  let data: unknown;
  try {
    data = field(JSON.parse(body), 'data');
  } catch {
    throw new ProviderError('provider');
  }
  if (!Array.isArray(data)) throw new ProviderError('provider');
  return uniqueGifs(data.map(toGif));
}
