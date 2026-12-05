import { describe, expect, it } from 'vitest';
import { HostError } from './host/host';
import { createKlipyProvider } from './klipy';
import { DEFAULT_PREFERENCES, type Locale, type Rating } from './preferences';
import { ProviderError } from './provider';
import { createFakeHost, type FakeHostOptions } from './testing/fakeHost';
import { KLIPY_INVALID_KEY_BODY, KLIPY_NO_RESULTS_BODY, klipyFetch } from './testing/klipyFixtures';

const KEY = 'klipy-test-key-789';
const PREFERENCES = { ...DEFAULT_PREFERENCES, provider: 'klipy' as const, klipyApiKey: KEY };
const API = `https://api.klipy.com/api/v1/${KEY}/gifs`;

async function trendingUrl(preferences = PREFERENCES): Promise<string | undefined> {
  const host = createFakeHost({ fetch: klipyFetch });
  await createKlipyProvider(host).trending(preferences);
  return host.fetches[0]?.url;
}

async function searchUrl(query: string, preferences = PREFERENCES): Promise<string | undefined> {
  const host = createFakeHost({ fetch: klipyFetch });
  await createKlipyProvider(host).search(query, preferences);
  return host.fetches[0]?.url;
}

describe('the KLIPY Provider: attribution', () => {
  it('credits KLIPY in the footer and asks for a "Search KLIPY" heading', () => {
    const provider = createKlipyProvider(createFakeHost());

    expect(provider.name).toBe('KLIPY');
    expect(provider.attribution).toEqual({ footer: 'Powered by KLIPY', heading: 'Search KLIPY' });
  });
});

describe('the KLIPY Provider: Trending', () => {
  it('asks KLIPY for 24 Trending GIFs with the key in the path, in the preferred locale and Rating', async () => {
    const host = createFakeHost({ fetch: klipyFetch });

    await createKlipyProvider(host).trending(PREFERENCES);

    expect(host.fetches).toEqual([
      {
        url: `${API}/trending?page=1&per_page=24&locale=us&content_filter=low`,
        encoding: 'text',
        timeoutMs: undefined,
      },
    ]);
  });

  it('never sends a customer id or ad parameters, so KLIPY returns no ads', async () => {
    const url = new URL((await trendingUrl()) ?? '');

    expect([...url.searchParams.keys()].sort()).toEqual([
      'content_filter',
      'locale',
      'page',
      'per_page',
    ]);
  });

  it('puts a key with URL characters in the path as one escaped segment', async () => {
    expect(await trendingUrl({ ...PREFERENCES, klipyApiKey: 'a/b?c' })).toBe(
      'https://api.klipy.com/api/v1/a%2Fb%3Fc/gifs/trending?page=1&per_page=24&locale=us&content_filter=low',
    );
  });

  it('maps the recorded response to 24 GIFs, in KLIPY’s order, with Thumbnail and Original', async () => {
    const gifs = await createKlipyProvider(createFakeHost({ fetch: klipyFetch })).trending(
      PREFERENCES,
    );

    expect(gifs).toHaveLength(24);
    expect(gifs[0]).toEqual({
      id: 'klipy-6147978600688869',
      title: "Adam Sandler's Happy Hanukkah Song",
      thumbnailUrl:
        'https://static.klipy.com/ii/39f2394ae36df6e199be9eb7c9fa1012/76/c6/NTEWpM9j.gif',
      originalUrl:
        'https://static.klipy.com/ii/39f2394ae36df6e199be9eb7c9fa1012/76/c6/iXHwIBhA.gif',
      originalSize: 7_078_391,
    });
    expect(gifs[23]?.title).toBe("Blake Lively's Sad Expression");
  });
});

describe('the KLIPY Provider: search', () => {
  it('asks KLIPY for 24 matches with the trimmed query, in the preferred locale and Rating', async () => {
    expect(await searchUrl('  happy dance \n')).toBe(
      `${API}/search?q=happy+dance&page=1&per_page=24&locale=us&content_filter=low`,
    );
  });

  it('maps the recorded response, keeping the Original’s size so a too-large one is caught', async () => {
    const gifs = await createKlipyProvider(createFakeHost({ fetch: klipyFetch })).search(
      'happy dance',
      PREFERENCES,
    );

    expect(gifs).toHaveLength(24);
    expect(gifs[0]?.title).toBe('Little Girl Dancing Happy Dance in Sunglasses');
    expect(gifs[14]).toMatchObject({ id: 'klipy-5495632591293401', originalSize: 11_967_114 });
  });

  it('returns no GIFs when nothing matches', async () => {
    const host = createFakeHost({
      fetch: () => ({ status: 200, ok: true, body: KLIPY_NO_RESULTS_BODY }),
    });

    expect(await createKlipyProvider(host).search('zzqxjvkwqpzzzqqxx', PREFERENCES)).toEqual([]);
  });
});

describe('the KLIPY Provider: Rating and locale', () => {
  // KLIPY's content filter, per docs.klipy.com/content-filtering: high = G only,
  // medium = up to PG, low = up to PG-13, off = everything up to R (no nudity).
  it.each([
    ['g', 'high'],
    ['pg', 'medium'],
    ['pg-13', 'low'],
    ['r', 'off'],
  ] satisfies [Rating, string][])('maps Rating %s to content_filter=%s', async (rating, filter) => {
    for (const url of [
      await trendingUrl({ ...PREFERENCES, rating }),
      await searchUrl('cats', { ...PREFERENCES, rating }),
    ]) {
      expect(new URL(url ?? '').searchParams.get('content_filter')).toBe(filter);
    }
  });

  // KLIPY takes a country-style code; these are the ones its feeds respond to.
  it.each([
    ['en', 'us'],
    ['es', 'es'],
    ['pt', 'pt'],
    ['fr', 'fr'],
    ['de', 'de'],
    ['it', 'it'],
    ['nl', 'nl'],
    ['ja', 'jp'],
    ['ko', 'ko'],
    ['zh-CN', 'cn'],
    ['ru', 'ru'],
  ] satisfies [Locale, string][])('maps language %s to locale=%s', async (locale, sent) => {
    for (const url of [
      await trendingUrl({ ...PREFERENCES, locale }),
      await searchUrl('cats', { ...PREFERENCES, locale }),
    ]) {
      expect(new URL(url ?? '').searchParams.get('locale')).toBe(sent);
    }
  });
});

describe('the KLIPY Provider: mapping one item', () => {
  const ITEM = {
    id: 1234,
    title: 'Wave',
    type: 'gif',
    file: {
      hd: { gif: { url: 'https://static.klipy.com/ii/a/hd.gif', size: 2048 } },
      xs: { gif: { url: 'https://static.klipy.com/ii/a/xs.gif', size: 64 } },
    },
  };
  const GIF = {
    id: 'klipy-1234',
    title: 'Wave',
    thumbnailUrl: 'https://static.klipy.com/ii/a/xs.gif',
    originalUrl: 'https://static.klipy.com/ii/a/hd.gif',
    originalSize: 2048,
  };

  async function mapBody(body: string): Promise<unknown> {
    const host = createFakeHost({ fetch: () => ({ status: 200, ok: true, body }) });
    return createKlipyProvider(host).trending(PREFERENCES);
  }

  async function mapItem(item: unknown): Promise<unknown> {
    return (
      (await mapBody(JSON.stringify({ result: true, data: { data: [item] } }))) as unknown[]
    )[0];
  }

  it('keeps every digit of an id too large for a JavaScript number', async () => {
    // 2^53 + 1: JSON.parse alone would round it to 9007199254740992.
    const body = `{"result":true,"data":{"data":[${JSON.stringify({ ...ITEM, id: 0 }).replace(
      '"id":0',
      '"id" : 9007199254740993',
    )}]}}`;

    expect(await mapBody(body)).toEqual([{ ...GIF, id: 'klipy-9007199254740993' }]);
  });

  it('accepts an id KLIPY sends as a string', async () => {
    expect(await mapItem({ ...ITEM, id: 'abc' })).toEqual({ ...GIF, id: 'klipy-abc' });
  });

  it.each([
    ['no id', { ...ITEM, id: undefined }],
    ['an empty id', { ...ITEM, id: '' }],
    ['a fractional id', { ...ITEM, id: 1.5 }],
    ['no files', { ...ITEM, file: undefined }],
    ['no Thumbnail', { ...ITEM, file: { hd: ITEM.file.hd } }],
    ['no Original', { ...ITEM, file: { xs: ITEM.file.xs } }],
    ['not an object', 1234],
  ])('skips an item with %s', async (_label, item) => {
    expect(await mapItem(item)).toBeUndefined();
  });

  it.each([
    ['an empty title', { ...ITEM, title: '' }, { title: 'Untitled GIF' }],
    ['no title', { ...ITEM, title: undefined }, { title: 'Untitled GIF' }],
    [
      'no Original size',
      { ...ITEM, file: { ...ITEM.file, hd: { gif: { url: GIF.originalUrl } } } },
      { originalSize: undefined },
    ],
    [
      'an Original size that is not a whole number',
      { ...ITEM, file: { ...ITEM.file, hd: { gif: { url: GIF.originalUrl, size: '2048' } } } },
      { originalSize: undefined },
    ],
  ])('repairs an item with %s', async (_label, item, repaired) => {
    expect(await mapItem(item)).toEqual({ ...GIF, ...repaired });
  });

  it('keeps only the first of several items with the same id', async () => {
    const body = JSON.stringify({ result: true, data: { data: [ITEM, { ...ITEM, title: 'x' }] } });

    expect(await mapBody(body)).toEqual([GIF]);
  });
});

/** Runs Trending and returns what it rejected with (or 'resolved'). */
async function trendingFailure(
  fetch: FakeHostOptions['fetch'],
  preferences = PREFERENCES,
): Promise<unknown> {
  return createKlipyProvider(createFakeHost({ fetch }))
    .trending(preferences)
    .then(
      () => 'resolved',
      (error: unknown) => error,
    );
}

describe('the KLIPY Provider: failures', () => {
  it('reports a missing key without calling KLIPY', async () => {
    const host = createFakeHost({ fetch: klipyFetch });
    const provider = createKlipyProvider(host);
    const noKey = { ...PREFERENCES, klipyApiKey: '', apiKey: 'a-giphy-key' };

    await expect(provider.trending(noKey)).rejects.toMatchObject({ kind: 'missing-key' });
    await expect(provider.search('cats', noKey)).rejects.toMatchObject({ kind: 'missing-key' });
    expect(host.fetches).toEqual([]);
  });

  it.each([
    ['HTTP 404 with KLIPY’s invalid-key body', 404, KLIPY_INVALID_KEY_BODY, 'invalid-key'],
    ['HTTP 404 with another body', 404, '<html>Not found</html>', 'provider'],
    ['HTTP 404 with result true', 404, '{"result":true}', 'provider'],
    ['HTTP 401', 401, '', 'invalid-key'],
    ['HTTP 403', 403, '', 'invalid-key'],
    ['HTTP 429', 429, '', 'rate-limited'],
    ['HTTP 500', 500, '', 'provider'],
  ])('maps %s to a %s error', async (_label, status, body, kind) => {
    const error = await trendingFailure(() => ({ status, ok: false, body }));

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind });
  });

  it.each([
    ['a timeout', new HostError('timeout')],
    ['a network failure', new HostError('network')],
    ['an error that quotes the request URL', new Error(`error sending request for url (${API})`)],
  ])('maps %s to an offline error', async (_label, failure) => {
    const error = await trendingFailure(() => {
      throw failure;
    });

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'offline' });
  });

  it.each([
    ['a body that is not JSON', '<html>Bad gateway</html>'],
    ['JSON null', 'null'],
    ['result false', '{"result":false,"data":{"data":[]}}'],
    ['no result flag', '{"data":{"data":[]}}'],
    ['no data', '{"result":true}'],
    ['a data list one level too high', '{"result":true,"data":[]}'],
    ['a data.data field that is not a list', '{"result":true,"data":{"data":{}}}'],
  ])('maps %s to a provider error', async (_label, body) => {
    const error = await trendingFailure(() => ({ status: 200, ok: true, body }));

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'provider' });
  });

  it('never puts the API key or the request URL in an error', async () => {
    const failures = await Promise.all([
      trendingFailure(() => ({ status: 404, ok: false, body: KLIPY_INVALID_KEY_BODY })),
      trendingFailure(() => ({ status: 200, ok: true, body: 'not json' })),
      trendingFailure(() => {
        throw new Error(`error sending request for url (${API}/trending?page=1)`);
      }),
    ]);

    for (const error of failures) {
      expect(error).toBeInstanceOf(ProviderError);
      const shown = JSON.stringify({ message: String(error), stack: (error as Error).stack });
      expect(shown).not.toContain(KEY);
      expect(shown).not.toContain('api.klipy.com');
    }
  });
});
