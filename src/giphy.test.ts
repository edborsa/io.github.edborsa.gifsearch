import { describe, expect, it } from 'vitest';
import { createGiphyProvider } from './giphy';
import { HostError } from './host/host';
import { DEFAULT_PREFERENCES } from './preferences';
import { ProviderError } from './provider';
import { createFakeHost, type FakeHostOptions } from './testing/fakeHost';
import {
  GIPHY_NO_RESULTS_BODY,
  GIPHY_UNAUTHORIZED_BODY,
  giphyFetch,
} from './testing/giphyFixtures';

const PREFERENCES = { ...DEFAULT_PREFERENCES, apiKey: 'test-key-123' };

describe('the GIPHY Provider: attribution', () => {
  it('credits GIPHY in the footer and needs no heading', () => {
    const provider = createGiphyProvider(createFakeHost());

    expect(provider.name).toBe('GIPHY');
    expect(provider.attribution).toEqual({ footer: 'Powered by GIPHY', heading: undefined });
  });
});

describe('the GIPHY Provider: Trending', () => {
  it('asks GIPHY for 24 Trending GIFs at the preferred Rating, with the key', async () => {
    const host = createFakeHost({ fetch: giphyFetch });

    await createGiphyProvider(host).trending({ ...PREFERENCES, rating: 'g' });

    expect(host.fetches).toEqual([
      {
        url: 'https://api.giphy.com/v1/gifs/trending?api_key=test-key-123&limit=24&offset=0&rating=g',
        encoding: 'text',
        timeoutMs: undefined,
      },
    ]);
  });

  it('maps the recorded response to 24 GIFs with Thumbnail and Original', async () => {
    const host = createFakeHost({ fetch: giphyFetch });

    const gifs = await createGiphyProvider(host).trending(PREFERENCES);

    expect(gifs).toHaveLength(24);
    expect(gifs[0]).toEqual({
      id: 'cTQlVCRG9xdpS',
      title: 'Miss U Sailor Moon GIF',
      thumbnailUrl:
        'https://media2.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmZDhwdW41dmN3NHY1ZTB0dngxMW40eWFxczdzOXBlOTB5NDg1NHAwdyZlcD12MV9naWZzX3RyZW5kaW5nJmN0PWc/cTQlVCRG9xdpS/100w.gif',
      originalUrl:
        'https://media2.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmZDhwdW41dmN3NHY1ZTB0dngxMW40eWFxczdzOXBlOTB5NDg1NHAwdyZlcD12MV9naWZzX3RyZW5kaW5nJmN0PWc/cTQlVCRG9xdpS/giphy.gif',
      originalSize: 189_440,
    });
    expect(gifs[21]?.originalSize).toBe(10_524_704);
  });
});

describe('the GIPHY Provider: search', () => {
  const SEARCH_URL = 'https://api.giphy.com/v1/gifs/search?api_key=test-key-123';

  async function searchUrl(query: string, preferences = PREFERENCES): Promise<string | undefined> {
    const host = createFakeHost({ fetch: giphyFetch });
    await createGiphyProvider(host).search(query, preferences);
    return host.fetches[0]?.url;
  }

  it('asks GIPHY for 24 matches at the preferred Rating, in the preferred language, with the key', async () => {
    expect(await searchUrl('happy dance', { ...PREFERENCES, rating: 'g', locale: 'pt' })).toBe(
      `${SEARCH_URL}&q=happy+dance&limit=24&offset=0&rating=g&lang=pt`,
    );
  });

  it('maps the recorded response to 24 GIFs with Thumbnail and Original', async () => {
    const host = createFakeHost({ fetch: giphyFetch });

    const gifs = await createGiphyProvider(host).search('happy dance', PREFERENCES);

    expect(gifs).toHaveLength(24);
    expect(gifs[0]).toEqual({
      id: 'fUQ4rhUZJYiQsas6WD',
      title: 'Happy Sesame Street GIF by Muppet Wiki',
      thumbnailUrl:
        'https://media1.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmODVka3F3YjM1OTdib2J5OGtsMml0ZGI3a25uMzczMDRrcjN2dTlrdyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/fUQ4rhUZJYiQsas6WD/100w.gif',
      originalUrl:
        'https://media1.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmODVka3F3YjM1OTdib2J5OGtsMml0ZGI3a25uMzczMDRrcjN2dTlrdyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/fUQ4rhUZJYiQsas6WD/giphy.gif',
      originalSize: 508_329,
    });
  });

  it('returns no GIFs when nothing matches', async () => {
    const host = createFakeHost({
      fetch: () => ({ status: 200, ok: true, body: GIPHY_NO_RESULTS_BODY }),
    });

    expect(await createGiphyProvider(host).search('zzqxjvkwqpzzzqqxx', PREFERENCES)).toEqual([]);
  });

  it('sends the query without surrounding whitespace', async () => {
    expect(await searchUrl('  cats \n')).toBe(
      `${SEARCH_URL}&q=cats&limit=24&offset=0&rating=pg-13&lang=en`,
    );
  });

  it.each([
    ['ASCII', 'a'.repeat(60), 'a'.repeat(50)],
    ['an emoji on the cut', `${'a'.repeat(49)}😀b`, 'a'.repeat(49)],
    ['an emoji that fits', `${'a'.repeat(48)}😀b`, `${'a'.repeat(48)}😀`],
  ])('cuts a query longer than GIPHY’s 50-character limit (%s)', async (_label, query, sent) => {
    const url = new URL((await searchUrl(query)) ?? '');

    expect(url.searchParams.get('q')).toBe(sent);
  });

  it('maps failures the same way as Trending', async () => {
    const host = createFakeHost({ fetch: () => ({ status: 429, ok: false, body: '' }) });

    await expect(createGiphyProvider(host).search('cats', PREFERENCES)).rejects.toMatchObject({
      kind: 'rate-limited',
    });
  });
});

describe('the GIPHY Provider: mapping one item', () => {
  const ITEM = {
    id: 'abc123',
    title: 'Wave GIF',
    images: {
      fixed_width_small: { url: 'https://media1.giphy.com/media/abc123/100w.gif' },
      original: { url: 'https://media1.giphy.com/media/abc123/giphy.gif', size: '2048' },
    },
  };
  const GIF = {
    id: 'abc123',
    title: 'Wave GIF',
    thumbnailUrl: 'https://media1.giphy.com/media/abc123/100w.gif',
    originalUrl: 'https://media1.giphy.com/media/abc123/giphy.gif',
    originalSize: 2048,
  };

  async function mapItem(item: unknown): Promise<unknown> {
    const body = JSON.stringify({ data: [item] });
    const host = createFakeHost({ fetch: () => ({ status: 200, ok: true, body }) });
    return (await createGiphyProvider(host).trending(PREFERENCES))[0];
  }

  it.each([
    ['no id', { ...ITEM, id: undefined }],
    ['a numeric id', { ...ITEM, id: 42 }],
    ['an empty id', { ...ITEM, id: '' }],
    ['no images', { ...ITEM, images: undefined }],
    ['no Thumbnail', { ...ITEM, images: { original: ITEM.images.original } }],
    ['no Original', { ...ITEM, images: { fixed_width_small: ITEM.images.fixed_width_small } }],
    ['not an object', 'abc123'],
  ])('skips an item with %s', async (_label, item) => {
    expect(await mapItem(item)).toBeUndefined();
  });

  it.each([
    ['an empty title', { ...ITEM, title: '' }, { title: 'Untitled GIF' }],
    ['no title', { ...ITEM, title: undefined }, { title: 'Untitled GIF' }],
    [
      'no Original size',
      { ...ITEM, images: { ...ITEM.images, original: { url: GIF.originalUrl } } },
      { originalSize: undefined },
    ],
    [
      'an Original size that is not a number',
      { ...ITEM, images: { ...ITEM.images, original: { url: GIF.originalUrl, size: '12kb' } } },
      { originalSize: undefined },
    ],
  ])('repairs an item with %s', async (_label, item, repaired) => {
    expect(await mapItem(item)).toEqual({ ...GIF, ...repaired });
  });

  it('keeps only the first of several items with the same id', async () => {
    const body = JSON.stringify({ data: [ITEM, { ...ITEM, title: 'Again' }] });
    const host = createFakeHost({ fetch: () => ({ status: 200, ok: true, body }) });

    expect(await createGiphyProvider(host).trending(PREFERENCES)).toEqual([GIF]);
  });
});

/** Runs Trending and returns what it rejected with (or 'resolved'). */
async function trendingFailure(fetch: FakeHostOptions['fetch']): Promise<unknown> {
  return createGiphyProvider(createFakeHost({ fetch }))
    .trending(PREFERENCES)
    .then(
      () => 'resolved',
      (error: unknown) => error,
    );
}

describe('the GIPHY Provider: failures', () => {
  it('reports a missing key without calling GIPHY', async () => {
    const host = createFakeHost({ fetch: giphyFetch });
    const provider = createGiphyProvider(host);
    const noKey = { ...PREFERENCES, apiKey: '', klipyApiKey: 'a-klipy-key' };

    await expect(provider.trending(noKey)).rejects.toMatchObject({ kind: 'missing-key' });
    await expect(provider.search('cats', noKey)).rejects.toMatchObject({ kind: 'missing-key' });
    expect(host.fetches).toEqual([]);
  });

  it.each([
    [401, 'invalid-key'],
    [403, 'invalid-key'],
    [429, 'rate-limited'],
    [404, 'provider'],
    [500, 'provider'],
  ])('maps HTTP %i to a %s error', async (status, kind) => {
    const error = await trendingFailure(() => ({
      status,
      ok: false,
      body: GIPHY_UNAUTHORIZED_BODY,
    }));

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind });
  });

  it.each([
    ['a timeout', new HostError('timeout')],
    ['a network failure', new HostError('network')],
    ['an error that quotes the request URL', new Error('GET failed: ?api_key=test-key-123')],
  ])('maps %s to an offline error', async (_label, failure) => {
    const error = await trendingFailure(() => {
      throw failure;
    });

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'offline' });
  });

  it.each([
    ['a body that is not JSON', '<html>Bad gateway</html>'],
    ['JSON without a data list', '{"meta":{"status":200}}'],
    ['a data field that is not a list', '{"data":{"id":"x"}}'],
    ['JSON null', 'null'],
  ])('maps %s to a provider error', async (_label, body) => {
    const error = await trendingFailure(() => ({ status: 200, ok: true, body }));

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'provider' });
  });

  it('never puts the API key in an error', async () => {
    const failures = await Promise.all([
      trendingFailure(() => ({ status: 401, ok: false, body: GIPHY_UNAUTHORIZED_BODY })),
      trendingFailure(() => ({ status: 200, ok: true, body: 'not json' })),
      trendingFailure(() => {
        throw new Error('GET https://api.giphy.com/v1/gifs/trending?api_key=test-key-123');
      }),
    ]);

    for (const error of failures) {
      expect(error).toBeInstanceOf(ProviderError);
      expect(
        JSON.stringify({ message: String(error), stack: (error as Error).stack }),
      ).not.toContain('test-key-123');
    }
  });
});
