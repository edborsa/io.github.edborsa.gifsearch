import { describe, expect, it } from 'vitest';
import { TINY_GIF_BASE64 } from './fixtureFiles';
import {
  GIPHY_NO_RESULTS_BODY,
  GIPHY_SEARCH_BODY,
  GIPHY_TRENDING_BODY,
  giphyFetch,
} from './giphyFixtures';

function request(url: string) {
  return { url, encoding: 'text' as const, timeoutMs: undefined };
}

describe('the GIPHY fixtures', () => {
  it('hold GIPHY responses without any API key', () => {
    for (const body of [GIPHY_TRENDING_BODY, GIPHY_SEARCH_BODY, GIPHY_NO_RESULTS_BODY]) {
      expect(body).not.toContain('api_key');
    }
  });

  it('answer Trending and search calls and media URLs as GIPHY would', () => {
    expect(giphyFetch(request('https://api.giphy.com/v1/gifs/search?q=cats')).body).toBe(
      GIPHY_SEARCH_BODY,
    );
    expect(giphyFetch(request('https://api.giphy.com/v1/gifs/trending?limit=24'))).toEqual({
      status: 200,
      ok: true,
      body: GIPHY_TRENDING_BODY,
    });
    expect(giphyFetch(request('https://media2.giphy.com/media/x/100w.gif')).body).toBe(
      TINY_GIF_BASE64,
    );
  });

  it('refuse anything they have no recording for, so a missing fixture fails loudly', () => {
    expect(() => giphyFetch(request('https://api.giphy.com/v1/stickers/search?q=cats'))).toThrow(
      'giphyFetch: no recorded response for https://api.giphy.com/v1/stickers/search?q=cats',
    );
  });
});
