import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import { createFakeHost, type FakeHost, type FakeHostOptions } from './testing/fakeHost';
import { installFakeIntersectionObserver } from './testing/fakeIntersectionObserver';
import { GIPHY_NO_RESULTS_BODY, giphyFetch } from './testing/giphyFixtures';

const API_KEY = 'test-key-123';

// Only timers are faked: the debounce runs on setTimeout, while testing-library
// polls with setInterval and Svelte flushes on microtasks.
beforeEach(() => {
  installFakeIntersectionObserver();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

function renderView(options: FakeHostOptions = {}) {
  const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY }, ...options });
  render(GifSearchView, { props: { host } });
  return host;
}

/** The `q` of every search request so far, in order. */
function searchedQueries(host: FakeHost): (string | null)[] {
  return host.fetches
    .map((request) => new URL(request.url))
    .filter((url) => url.pathname === '/v1/gifs/search')
    .map((url) => url.searchParams.get('q'));
}

async function shownTitles(name: string): Promise<(string | null)[]> {
  const grid = await screen.findByRole('list', { name });
  return within(grid)
    .getAllByRole('listitem')
    .map((tile) => tile.getAttribute('aria-label'));
}

describe('GifSearchView search as you type', () => {
  it('searches GIPHY once the user pauses typing, and shows the matches', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    for (const query of ['h', 'ha', 'happy', 'happy d', 'happy dance']) {
      host.typeQuery(query);
      await vi.advanceTimersByTimeAsync(499);
    }
    expect(searchedQueries(host)).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);

    expect(searchedQueries(host)).toEqual(['happy dance']);
    const titles = await shownTitles('GIFs for “happy dance”');
    expect(titles).toHaveLength(24);
    expect(titles[0]).toBe('Happy Sesame Street GIF by Muppet Wiki');
    expect(screen.queryByRole('list', { name: 'Trending GIFs' })).toBeNull();
  });

  it('sends one request per pause, not per keystroke', async () => {
    const host = renderView();

    host.typeQuery('cat');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('cats');
    host.typeQuery('cats d');
    await vi.advanceTimersByTimeAsync(500);

    expect(searchedQueries(host)).toEqual(['cat', 'cats d']);
  });

  it('does not search again when only surrounding spaces change', async () => {
    const host = renderView();

    host.typeQuery('cats');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('cats ');
    host.typeQuery(' cats');
    await vi.advanceTimersByTimeAsync(500);

    expect(searchedQueries(host)).toEqual(['cats']);
  });

  it('drops a search the user typed back out before the pause ended', async () => {
    const host = renderView();

    host.typeQuery('cats');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('cats!');
    await vi.advanceTimersByTimeAsync(100);
    host.typeQuery('cats');
    await vi.advanceTimersByTimeAsync(500);

    expect(searchedQueries(host)).toEqual(['cats']);
  });

  it('stops searching when the view closes', async () => {
    const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY } });
    const { unmount } = render(GifSearchView, { props: { host } });
    host.typeQuery('cats');

    unmount();
    host.typeQuery('dogs');
    await vi.advanceTimersByTimeAsync(500);

    expect(searchedQueries(host)).toEqual([]);
  });
});

describe('GifSearchView clearing the search bar', () => {
  function trendingRequests(host: FakeHost): number {
    return host.fetches.filter((request) => request.url.includes('/trending?')).length;
  }

  it('goes back to Trending when the query is cleared', async () => {
    const host = renderView();
    host.typeQuery('happy dance');
    await vi.advanceTimersByTimeAsync(500);
    await screen.findByRole('list', { name: 'GIFs for “happy dance”' });

    host.typeQuery('');
    await vi.advanceTimersByTimeAsync(500);

    const titles = await shownTitles('Trending GIFs');
    expect(titles[0]).toBe('Miss U Sailor Moon GIF');
    expect(trendingRequests(host)).toBe(2);
  });

  it('treats a query of only spaces as cleared', async () => {
    const host = renderView();
    host.typeQuery('cats');
    await vi.advanceTimersByTimeAsync(500);

    host.typeQuery('   ');
    await vi.advanceTimersByTimeAsync(500);

    await screen.findByRole('list', { name: 'Trending GIFs' });
    expect(searchedQueries(host)).toEqual(['cats']);
  });

  it('does not reload Trending when Asyar reports the empty search bar on open', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.typeQuery('');
    await vi.advanceTimersByTimeAsync(500);

    expect(trendingRequests(host)).toBe(1);
  });
});

describe('GifSearchView searching with the preferences', () => {
  function searchParams(host: FakeHost): URLSearchParams[] {
    return host.fetches
      .map((request) => new URL(request.url))
      .filter((url) => url.pathname === '/v1/gifs/search')
      .map((url) => url.searchParams);
  }

  it('searches in the preferred language at the preferred Rating', async () => {
    const host = renderView({ preferences: { apiKey: API_KEY, locale: 'es', rating: 'g' } });

    host.typeQuery('gato');
    await vi.advanceTimersByTimeAsync(500);

    expect(searchParams(host).map((params) => [params.get('lang'), params.get('rating')])).toEqual([
      ['es', 'g'],
    ]);
  });

  it.each([
    ['locale', { locale: 'pt' }, 'lang', 'pt'],
    ['Rating', { rating: 'r' }, 'rating', 'r'],
  ] as const)(
    'runs the current search again when the %s changes',
    async (_label, change, param, value) => {
      const host = renderView();
      host.typeQuery('happy dance');
      await vi.advanceTimersByTimeAsync(500);
      await screen.findByRole('list', { name: 'GIFs for “happy dance”' });

      host.changePreferences(change);

      await screen.findByRole('list', { name: 'GIFs for “happy dance”' });
      expect(searchParams(host).map((params) => [params.get('q'), params.get(param)])).toEqual([
        ['happy dance', param === 'lang' ? 'en' : 'pg-13'],
        ['happy dance', value],
      ]);
      expect(screen.queryByRole('list', { name: 'Trending GIFs' })).toBeNull();
    },
  );
});

describe('GifSearchView when nothing matches', () => {
  it('says "No GIFs found" instead of an empty grid', async () => {
    const host = renderView({
      fetch: (request) =>
        request.url.includes('/search?')
          ? { status: 200, ok: true, body: GIPHY_NO_RESULTS_BODY }
          : giphyFetch(request),
    });
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.typeQuery('zzqxjvkwqpzzzqqxx');
    await vi.advanceTimersByTimeAsync(500);

    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('No GIFs found');
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('GifSearchView with responses arriving out of order', () => {
  /** Answers each search only when the test says so. */
  function controlledSearches() {
    const answers = new Map<string, (response: ReturnType<typeof giphyFetch>) => void>();
    const fetch: FakeHostOptions['fetch'] = (request) => {
      const query = new URL(request.url).searchParams.get('q');
      if (query === null) return giphyFetch(request);
      return new Promise((resolve) => answers.set(query, resolve));
    };
    function answer(query: string, response = giphyFetch({ ...REQUEST, url: SEARCH_URL })) {
      answers.get(query)?.(response);
    }
    return { fetch, answer };
  }
  const SEARCH_URL = 'https://api.giphy.com/v1/gifs/search?q=x';
  const REQUEST = { url: SEARCH_URL, encoding: 'text', timeoutMs: undefined } as const;

  it('shows the newest query’s GIFs even when an older response arrives later', async () => {
    const searches = controlledSearches();
    const host = renderView({ fetch: searches.fetch });
    host.typeQuery('cat');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('dog');
    await vi.advanceTimersByTimeAsync(500);

    searches.answer('dog');
    await screen.findByRole('list', { name: 'GIFs for “dog”' });
    searches.answer('cat');
    await vi.advanceTimersByTimeAsync(0);

    expect(screen.getByRole('list', { name: 'GIFs for “dog”' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'GIFs for “cat”' })).toBeNull();
  });

  it('stays on Trending when a search answers after the query was cleared', async () => {
    const searches = controlledSearches();
    const host = renderView({ fetch: searches.fetch });
    host.typeQuery('cat');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('');
    await vi.advanceTimersByTimeAsync(500);
    await screen.findByRole('list', { name: 'Trending GIFs' });

    searches.answer('cat');
    await vi.advanceTimersByTimeAsync(0);

    expect(screen.getByRole('list', { name: 'Trending GIFs' })).toBeTruthy();
  });

  it('ignores an older search that fails after a newer one succeeded', async () => {
    const searches = controlledSearches();
    const host = renderView({ fetch: searches.fetch });
    host.typeQuery('cat');
    await vi.advanceTimersByTimeAsync(500);
    host.typeQuery('dog');
    await vi.advanceTimersByTimeAsync(500);

    searches.answer('dog');
    await screen.findByRole('list', { name: 'GIFs for “dog”' });
    searches.answer('cat', { status: 500, ok: false, body: '' });
    await vi.advanceTimersByTimeAsync(0);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('list', { name: 'GIFs for “dog”' })).toBeTruthy();
  });
});
