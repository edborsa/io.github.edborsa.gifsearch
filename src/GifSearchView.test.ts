import { render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import { HostError, type HttpResponse } from './host/host';
import {
  createFakeHost,
  type FakeFetch,
  type FakeHost,
  type FakeHostOptions,
} from './testing/fakeHost';
import {
  installFakeIntersectionObserver,
  type FakeViewport,
} from './testing/fakeIntersectionObserver';
import { GIPHY_TRENDING_BODY, GIPHY_UNAUTHORIZED_BODY, giphyFetch } from './testing/giphyFixtures';

const API_KEY = 'test-key-123';

// jsdom has no IntersectionObserver; each test scrolls tiles into view itself.
let viewport: FakeViewport;
beforeEach(() => {
  viewport = installFakeIntersectionObserver();
});

function renderView(options: FakeHostOptions = {}) {
  const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY }, ...options });
  render(GifSearchView, { props: { host } });
  return host;
}

describe('GifSearchView', () => {
  it('shows the "Powered by GIPHY" attribution', () => {
    renderView();

    expect(screen.getByText('Powered by GIPHY')).toBeTruthy();
  });

  it.each([
    ['the grid', 'list', giphyFetch],
    ['an error', 'alert', () => ({ status: 401, ok: false, body: GIPHY_UNAUTHORIZED_BODY })],
  ] satisfies [string, string, FakeHostOptions['fetch']][])(
    'keeps "Powered by GIPHY" visible below %s',
    async (_label, role, fetch) => {
      renderView({ fetch });

      await screen.findByRole(role);

      expect(screen.getByText('Powered by GIPHY')).toBeTruthy();
    },
  );

  it('opens on 24 Trending GIFs, one tile each', async () => {
    renderView();

    const grid = await screen.findByRole('list', { name: 'Trending GIFs' });
    const tiles = within(grid).getAllByRole('listitem');

    expect(tiles).toHaveLength(24);
    expect(tiles[0]?.getAttribute('aria-label')).toBe('Miss U Sailor Moon GIF');
    expect(tiles[23]?.getAttribute('aria-label')).toBe('I Love Hearts GIF');
  });
});

describe('GifSearchView Thumbnails', () => {
  const TINY_GIF_DATA_URL =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const FIRST_THUMBNAIL =
    'https://media2.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmZDhwdW41dmN3NHY1ZTB0dngxMW40eWFxczdzOXBlOTB5NDg1NHAwdyZlcD12MV9naWZzX3RyZW5kaW5nJmN0PWc/cTQlVCRG9xdpS/100w.gif';

  async function trendingTiles(): Promise<HTMLElement[]> {
    const grid = await screen.findByRole('list', { name: 'Trending GIFs' });
    return within(grid).getAllByRole('listitem');
  }

  function thumbnailFetches(host: FakeHost): FakeFetch[] {
    return host.fetches.filter((request) => request.encoding === 'base64');
  }

  function shownImage(tile: HTMLElement | undefined): string | null | undefined {
    return tile?.querySelector('img')?.getAttribute('src');
  }

  function hasPlaceholder(tile: HTMLElement | undefined): boolean {
    return tile?.querySelector('.placeholder') != null;
  }

  it('shows a placeholder in every tile and loads nothing until tiles come into view', async () => {
    const host = renderView();

    const tiles = await trendingTiles();

    expect(viewport.observed()).toHaveLength(24);
    expect(tiles.every(hasPlaceholder)).toBe(true);
    expect(thumbnailFetches(host)).toEqual([]);
  });

  it('fetches a Thumbnail as base64 when its tile comes into view and shows it animated', async () => {
    const host = renderView();
    const tiles = await trendingTiles();

    viewport.scroll(tiles.slice(0, 4), true);

    await waitFor(() => {
      expect(shownImage(tiles[0])).toBe(TINY_GIF_DATA_URL);
    });
    expect(thumbnailFetches(host)).toHaveLength(4);
    expect(thumbnailFetches(host)[0]?.url).toBe(FIRST_THUMBNAIL);
    expect(tiles.slice(0, 4).map(shownImage)).toEqual(Array(4).fill(TINY_GIF_DATA_URL));
    expect(tiles.slice(0, 4).some(hasPlaceholder)).toBe(false);
    expect(tiles.slice(4).every(hasPlaceholder)).toBe(true);
  });

  it('keeps the placeholder while a Thumbnail is still loading', async () => {
    const host = renderView({
      fetch: (request) =>
        request.encoding === 'base64' ? new Promise(() => {}) : giphyFetch(request),
    });
    const tiles = await trendingTiles();

    viewport.scroll(tiles.slice(0, 1), true);

    await waitFor(() => {
      expect(thumbnailFetches(host)).toHaveLength(1);
    });
    expect(hasPlaceholder(tiles[0])).toBe(true);
    expect(shownImage(tiles[0])).toBeUndefined();
  });

  it('ignores tiles that are reported but not in view', async () => {
    const host = renderView();
    const tiles = await trendingTiles();

    viewport.scroll(tiles, false);
    await Promise.resolve();

    expect(thumbnailFetches(host)).toEqual([]);
  });

  it('fetches each Thumbnail once, even when its tile comes into view again', async () => {
    const host = renderView();
    const tiles = await trendingTiles();

    viewport.scroll(tiles.slice(0, 1), true);
    viewport.scroll(tiles.slice(0, 1), false);
    viewport.scroll(tiles.slice(0, 1), true);

    await waitFor(() => {
      expect(shownImage(tiles[0])).toBe(TINY_GIF_DATA_URL);
    });
    expect(thumbnailFetches(host)).toHaveLength(1);
  });

  it.each([
    ['the request fails', () => Promise.reject(new HostError('network'))],
    ['the CDN answers 404', () => ({ status: 404, ok: false, body: '' })],
  ] satisfies [string, FakeHostOptions['fetch']][])(
    'keeps the placeholder when %s',
    async (_label, failThumbnail) => {
      renderView({
        fetch: (request) =>
          request.url === FIRST_THUMBNAIL ? failThumbnail() : giphyFetch(request),
      });
      const tiles = await trendingTiles();

      viewport.scroll(tiles.slice(0, 2), true);

      // Both loads start together; once the second shows, the first has settled too.
      await waitFor(() => {
        expect(shownImage(tiles[1])).toBe(TINY_GIF_DATA_URL);
      });
      expect(hasPlaceholder(tiles[0])).toBe(true);
      expect(shownImage(tiles[0])).toBeUndefined();
    },
  );

  it('stops watching tiles when the view closes', async () => {
    const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY } });
    const { unmount } = render(GifSearchView, { props: { host } });
    await trendingTiles();

    unmount();

    expect(viewport.observed()).toEqual([]);
  });
});

describe('GifSearchView with a key GIPHY rejects', () => {
  it.each([401, 403])('asks the user to fix the key in preferences on HTTP %i', async (status) => {
    renderView({ fetch: () => ({ status, ok: false, body: GIPHY_UNAUTHORIZED_BODY }) });

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toContain('GIPHY rejected your API key');
    expect(alert.textContent).toContain("Fix it in GIF Search's extension preferences");
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('never shows or logs the key', async () => {
    const consoleCalls = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method),
    );
    renderView({ fetch: () => ({ status: 401, ok: false, body: GIPHY_UNAUTHORIZED_BODY }) });

    await screen.findByRole('alert');

    expect(document.body.innerHTML).not.toContain(API_KEY);
    expect(JSON.stringify(consoleCalls.flatMap((spy) => spy.mock.calls))).not.toContain(API_KEY);
  });
});

describe('GifSearchView when Trending fails for another reason', () => {
  it.each([
    [
      'GIPHY rate-limits the key',
      () => ({ status: 429, ok: false, body: '' }),
      'GIPHY is limiting requests right now. Try again later.',
    ],
    [
      'GIPHY is unreachable',
      () => Promise.reject(new HostError('network')),
      "Couldn't reach GIPHY. You may be offline, or the request failed or timed out.",
    ],
    [
      'the request times out',
      () => Promise.reject(new HostError('timeout')),
      "Couldn't reach GIPHY. You may be offline, or the request failed or timed out.",
    ],
    [
      'the request fails with an untyped error that quotes the URL',
      () => Promise.reject(new Error(`fetch_url: https://api.giphy.com/?api_key=${API_KEY}`)),
      "Couldn't reach GIPHY. You may be offline, or the request failed or timed out.",
    ],
    [
      'GIPHY sends garbage',
      () => ({ status: 200, ok: true, body: '<html>' }),
      "Couldn't load GIFs from GIPHY. Something went wrong on GIPHY's side.",
    ],
    [
      'GIPHY answers with a server error',
      () => ({ status: 500, ok: false, body: '' }),
      "Couldn't load GIFs from GIPHY. Something went wrong on GIPHY's side.",
    ],
  ] satisfies [string, FakeHostOptions['fetch'], string][])(
    'says so when %s',
    async (_label, fetch, message) => {
      renderView({ fetch });

      const alert = await screen.findByRole('alert');

      expect(alert.textContent).toBe(message);
      expect(document.body.innerHTML).not.toContain(API_KEY);
      expect(screen.queryByRole('list')).toBeNull();
    },
  );
});

describe('GifSearchView when preferences change', () => {
  function apiRequests(host: FakeHost): URLSearchParams[] {
    return host.fetches
      .filter((request) => request.url.startsWith('https://api.giphy.com/'))
      .map((request) => new URL(request.url).searchParams);
  }

  it('asks GIPHY for Trending at the preferred Rating', async () => {
    const host = renderView({ preferences: { apiKey: API_KEY, rating: 'pg' } });

    await screen.findByRole('list', { name: 'Trending GIFs' });

    expect(apiRequests(host).map((params) => params.get('rating'))).toEqual(['pg']);
  });

  it('reloads Trending at the new Rating, without a reload of the view', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.changePreferences({ rating: 'g' });

    await waitFor(() => {
      expect(apiRequests(host).map((params) => params.get('rating'))).toEqual(['pg-13', 'g']);
    });
    expect(await screen.findByRole('list', { name: 'Trending GIFs' })).toBeTruthy();
  });

  it('reloads when the locale changes', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.changePreferences({ locale: 'es' });

    await waitFor(() => {
      expect(apiRequests(host)).toHaveLength(2);
    });
    expect(await screen.findByRole('list', { name: 'Trending GIFs' })).toBeTruthy();
  });

  it('loads Trending once the user fixes a rejected key in preferences', async () => {
    const VALID_KEY = 'fixed-key-456';
    const host = renderView({
      fetch: (request) =>
        request.url.includes(`api_key=${VALID_KEY}`) || !request.url.includes('api_key=')
          ? giphyFetch(request)
          : { status: 401, ok: false, body: GIPHY_UNAUTHORIZED_BODY },
    });
    await screen.findByRole('alert');

    host.changePreferences({ apiKey: VALID_KEY });

    expect(await screen.findByRole('list', { name: 'Trending GIFs' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.innerHTML).not.toContain(VALID_KEY);
  });

  it('stops reloading once the view has closed', async () => {
    const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY } });
    const { unmount } = render(GifSearchView, { props: { host } });
    await screen.findByRole('list', { name: 'Trending GIFs' });

    unmount();
    host.changePreferences({ rating: 'r' });

    expect(apiRequests(host)).toHaveLength(1);
  });

  it('never lets a response for the old Rating replace the one for the new Rating', async () => {
    const ONE_GIF_BODY = JSON.stringify({
      data: [
        {
          id: 'gRated',
          title: 'G-rated GIF',
          images: {
            fixed_width_small: { url: 'https://media1.giphy.com/media/gRated/100w.gif' },
            original: { url: 'https://media1.giphy.com/media/gRated/giphy.gif', size: '1' },
          },
        },
      ],
    });
    const pending = new Map<string, (response: HttpResponse) => void>();
    const host = renderView({
      fetch: (request) =>
        request.url.startsWith('https://api.giphy.com/')
          ? new Promise((resolve) => {
              pending.set(new URL(request.url).searchParams.get('rating') ?? '', resolve);
            })
          : giphyFetch(request),
    });
    await waitFor(() => {
      expect(pending.has('pg-13')).toBe(true);
    });

    host.changePreferences({ rating: 'g' });
    await waitFor(() => {
      expect(pending.has('g')).toBe(true);
    });
    pending.get('g')?.({ status: 200, ok: true, body: ONE_GIF_BODY });
    await screen.findByRole('listitem', { name: 'G-rated GIF' });
    pending.get('pg-13')?.({ status: 200, ok: true, body: GIPHY_TRENDING_BODY });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const grid = screen.getByRole('list', { name: 'Trending GIFs' });
    expect(
      within(grid)
        .getAllByRole('listitem')
        .map((tile) => tile.ariaLabel),
    ).toEqual(['G-rated GIF']);
  });
});
