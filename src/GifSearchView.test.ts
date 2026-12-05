import { render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import { HostError } from './host/host';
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
import { UNAUTHORIZED_BODY, giphyFetch } from './testing/giphyFixtures';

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
    ['an error', 'alert', () => ({ status: 401, ok: false, body: UNAUTHORIZED_BODY })],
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
    renderView({ fetch: () => ({ status, ok: false, body: UNAUTHORIZED_BODY }) });

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toContain('GIPHY rejected your API key');
    expect(alert.textContent).toContain("Fix it in GIF Search's extension preferences");
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('never shows or logs the key', async () => {
    const consoleCalls = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method),
    );
    renderView({ fetch: () => ({ status: 401, ok: false, body: UNAUTHORIZED_BODY }) });

    await screen.findByRole('alert');

    expect(document.body.innerHTML).not.toContain(API_KEY);
    expect(JSON.stringify(consoleCalls.flatMap((spy) => spy.mock.calls))).not.toContain(API_KEY);
  });
});

describe('GifSearchView when Trending fails for another reason', () => {
  it.each([
    ['GIPHY is unreachable', () => Promise.reject(new HostError('network'))],
    ['GIPHY rate-limits the key', () => ({ status: 429, ok: false, body: '' })],
    ['GIPHY sends garbage', () => ({ status: 200, ok: true, body: '<html>' })],
  ] satisfies [string, FakeHostOptions['fetch']][])(
    'shows that GIFs could not be loaded when %s',
    async (_label, fetch) => {
      renderView({ fetch });

      const alert = await screen.findByRole('alert');

      expect(alert.textContent).toContain("Couldn't load GIFs from GIPHY.");
      expect(alert.textContent).not.toContain(API_KEY);
    },
  );
});
