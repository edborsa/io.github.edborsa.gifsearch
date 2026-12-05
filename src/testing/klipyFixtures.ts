/**
 * Recorded KLIPY responses (API key stripped from the request path; the bodies never held it).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HttpResponse } from '../host/host';
import type { FakeFetch } from './fakeHost';
import { TINY_GIF_BASE64 } from './giphyFixtures';

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), 'src/testing/fixtures', name), 'utf8');
}

/** GET /api/v1/{key}/gifs/trending?page=1&per_page=24&locale=us&content_filter=low → 200 with 24 GIFs. */
export const KLIPY_TRENDING_BODY = fixture('klipy-trending.json');

/**
 * GET /api/v1/{key}/gifs/search?q=happy%20dance&page=1&per_page=24&locale=us&content_filter=low
 * → 200 with 24 GIFs. Item 14's hd GIF is 11,967,114 bytes: over the 10 MiB cap.
 */
export const KLIPY_SEARCH_BODY = fixture('klipy-search.json');

/** A search nothing matches → 200 with an empty `data.data` list. */
export const KLIPY_NO_RESULTS_BODY = fixture('klipy-search-empty.json');

/** Any KLIPY call with an invalid or empty key → 404 with this body. */
export const KLIPY_INVALID_KEY_BODY = fixture('klipy-invalid-key.json');

const API = /^https:\/\/api\.klipy\.com\/api\/v1\/[^/]+\/gifs\/(trending|search)\?/;

/**
 * A fake-host fetch handler that answers KLIPY the way a valid key would:
 * the recorded Trending response, the recorded "happy dance" results for every
 * search, and the tiny GIF for any media URL.
 */
export function klipyFetch(request: FakeFetch): HttpResponse {
  const endpoint = API.exec(request.url)?.[1];
  if (endpoint === 'trending') return { status: 200, ok: true, body: KLIPY_TRENDING_BODY };
  if (endpoint === 'search') return { status: 200, ok: true, body: KLIPY_SEARCH_BODY };
  if (request.url.startsWith('https://static.klipy.com/')) {
    return { status: 200, ok: true, body: TINY_GIF_BASE64 };
  }
  throw new Error(`klipyFetch: no recorded response for ${request.url}`);
}
