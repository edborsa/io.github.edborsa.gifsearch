/**
 * Recorded GIPHY responses (API key stripped) and a tiny real GIF, for tests.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HttpResponse } from '../host/host';
import type { FakeFetch } from './fakeHost';

function fixture(name: string): Buffer {
  return readFileSync(join(process.cwd(), 'src/testing/fixtures', name));
}

/** GET /v1/gifs/trending?limit=24&offset=0&rating=pg-13 → 200 with 24 GIFs. */
export const TRENDING_BODY = fixture('giphy-trending.json').toString('utf8');

/** GET /v1/gifs/search?q=happy%20dance&limit=24&offset=0&rating=pg-13&lang=en → 200 with 24 GIFs. */
export const SEARCH_BODY = fixture('giphy-search.json').toString('utf8');

/** A search nothing matches → 200 with an empty `data` list. */
export const NO_RESULTS_BODY = fixture('giphy-search-empty.json').toString('utf8');

/** Any GIPHY call with an invalid or missing key → 401. */
export const UNAUTHORIZED_BODY = fixture('giphy-401.json').toString('utf8');

/** A real 1×1 GIF89a (42 bytes), as standard base64. */
export const TINY_GIF_BASE64 = fixture('tiny.gif').toString('base64');

/**
 * A fake-host fetch handler that answers GIPHY the way a valid key would:
 * the recorded Trending response, the recorded "happy dance" results for every
 * search, and the tiny GIF for any media URL.
 */
export function giphyFetch(request: FakeFetch): HttpResponse {
  if (request.url.startsWith('https://api.giphy.com/v1/gifs/trending?')) {
    return { status: 200, ok: true, body: TRENDING_BODY };
  }
  if (request.url.startsWith('https://api.giphy.com/v1/gifs/search?')) {
    return { status: 200, ok: true, body: SEARCH_BODY };
  }
  if (/^https:\/\/media\d*\.giphy\.com\//.test(request.url)) {
    return { status: 200, ok: true, body: TINY_GIF_BASE64 };
  }
  throw new Error(`giphyFetch: no recorded response for ${request.url}`);
}
