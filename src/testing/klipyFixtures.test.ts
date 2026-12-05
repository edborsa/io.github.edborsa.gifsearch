import { describe, expect, it } from 'vitest';
import { TINY_GIF_BASE64 } from './giphyFixtures';
import {
  KLIPY_INVALID_KEY_BODY,
  KLIPY_NO_RESULTS_BODY,
  KLIPY_SEARCH_BODY,
  KLIPY_TRENDING_BODY,
  klipyFetch,
} from './klipyFixtures';

function request(url: string) {
  return { url, encoding: 'text' as const, timeoutMs: undefined };
}

describe('the KLIPY fixtures', () => {
  it('hold KLIPY responses without any customer id or API key field', () => {
    for (const body of [
      KLIPY_TRENDING_BODY,
      KLIPY_SEARCH_BODY,
      KLIPY_NO_RESULTS_BODY,
      KLIPY_INVALID_KEY_BODY,
    ]) {
      expect(body).not.toMatch(/customer|app_key|api_key|api\.klipy\.com/);
    }
  });

  it('answer Trending and search calls and media URLs as KLIPY would', () => {
    expect(klipyFetch(request('https://api.klipy.com/api/v1/k/gifs/search?q=cats')).body).toBe(
      KLIPY_SEARCH_BODY,
    );
    expect(klipyFetch(request('https://api.klipy.com/api/v1/k/gifs/trending?page=1'))).toEqual({
      status: 200,
      ok: true,
      body: KLIPY_TRENDING_BODY,
    });
    expect(klipyFetch(request('https://static.klipy.com/ii/a/b/c/x.gif')).body).toBe(
      TINY_GIF_BASE64,
    );
  });

  it('refuse anything they have no recording for, so a missing fixture fails loudly', () => {
    expect(() => klipyFetch(request('https://api.klipy.com/api/v1/k/stickers/search?q=a'))).toThrow(
      'klipyFetch: no recorded response for https://api.klipy.com/api/v1/k/stickers/search?q=a',
    );
  });
});
