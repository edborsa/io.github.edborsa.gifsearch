/**
 * Recorded GIPHY responses (API key stripped), for tests.
 */
import type { HttpResponse } from '../host/host';
import type { FakeFetch } from './fakeHost';
import { TINY_GIF_BASE64, readFixture } from './fixtureFiles';

/** GET /v1/gifs/trending?limit=24&offset=0&rating=pg-13 → 200 with 24 GIFs. */
export const GIPHY_TRENDING_BODY = readFixture('giphy-trending.json');

/** GET /v1/gifs/search?q=happy%20dance&limit=24&offset=0&rating=pg-13&lang=en → 200 with 24 GIFs. */
export const GIPHY_SEARCH_BODY = readFixture('giphy-search.json');

/** A search nothing matches → 200 with an empty `data` list. */
export const GIPHY_NO_RESULTS_BODY = readFixture('giphy-search-empty.json');

/** Any GIPHY call with an invalid or missing key → 401. */
export const GIPHY_UNAUTHORIZED_BODY = readFixture('giphy-401.json');

/**
 * A fake-host fetch handler that answers GIPHY the way a valid key would:
 * the recorded Trending response, the recorded "happy dance" GIFs for every
 * search, and the tiny GIF for any media URL.
 */
export function giphyFetch(request: FakeFetch): HttpResponse {
  if (request.url.startsWith('https://api.giphy.com/v1/gifs/trending?')) {
    return { status: 200, ok: true, body: GIPHY_TRENDING_BODY };
  }
  if (request.url.startsWith('https://api.giphy.com/v1/gifs/search?')) {
    return { status: 200, ok: true, body: GIPHY_SEARCH_BODY };
  }
  if (/^https:\/\/media\d*\.giphy\.com\//.test(request.url)) {
    return { status: 200, ok: true, body: TINY_GIF_BASE64 };
  }
  throw new Error(`giphyFetch: no recorded response for ${request.url}`);
}
