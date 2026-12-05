import { describe, expect, it } from 'vitest';
import { TINY_GIF_BASE64, TRENDING_BODY, giphyFetch } from './giphyFixtures';

function request(url: string) {
  return { url, encoding: 'text' as const, timeoutMs: undefined };
}

describe('the GIPHY fixtures', () => {
  it('hold a real GIF89a and a Trending response without any API key', () => {
    expect(TINY_GIF_BASE64).toBe('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
    expect(TRENDING_BODY).not.toContain('api_key');
  });

  it('answer Trending calls and media URLs as GIPHY would', () => {
    expect(giphyFetch(request('https://api.giphy.com/v1/gifs/trending?limit=24'))).toEqual({
      status: 200,
      ok: true,
      body: TRENDING_BODY,
    });
    expect(giphyFetch(request('https://media2.giphy.com/media/x/100w.gif')).body).toBe(
      TINY_GIF_BASE64,
    );
  });

  it('refuse anything they have no recording for, so a missing fixture fails loudly', () => {
    expect(() => giphyFetch(request('https://api.giphy.com/v1/gifs/search?q=cats'))).toThrow(
      'giphyFetch: no recorded response for https://api.giphy.com/v1/gifs/search?q=cats',
    );
  });
});
