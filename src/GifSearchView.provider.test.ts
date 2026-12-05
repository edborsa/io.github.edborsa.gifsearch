import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import { HostError, type HttpResponse } from './host/host';
import {
  createFakeHost,
  type FakeFetch,
  type FakeHost,
  type FakeHostOptions,
} from './testing/fakeHost';
import { installFakeIntersectionObserver } from './testing/fakeIntersectionObserver';
import { TINY_GIF_BASE64 } from './testing/fixtureFiles';
import { GIPHY_TRENDING_BODY, giphyFetch } from './testing/giphyFixtures';
import { KLIPY_INVALID_KEY_BODY, klipyFetch } from './testing/klipyFixtures';

const GIPHY_KEY = 'giphy-key-123';
const KLIPY_KEY = 'klipy-key-456';
const KLIPY_PREFERENCES = { provider: 'klipy', apiKey: GIPHY_KEY, klipyApiKey: KLIPY_KEY } as const;

/** The first KLIPY Trending GIF in the recorded response. */
const KLIPY_FIRST_TITLE = "Adam Sandler's Happy Hanukkah Song";
const KLIPY_FIRST_ORIGINAL =
  'https://static.klipy.com/ii/39f2394ae36df6e199be9eb7c9fa1012/76/c6/iXHwIBhA.gif';
const GIPHY_FIRST_TITLE = 'Miss U Sailor Moon GIF';

/** Answers GIPHY and KLIPY the way valid keys would. */
function anyProvider(request: FakeFetch): HttpResponse | Promise<HttpResponse> {
  return request.url.includes('klipy.com/') ? klipyFetch(request) : giphyFetch(request);
}

// Only timers are faked: the debounce runs on setTimeout, while testing-library
// polls with setInterval and Svelte flushes on microtasks.
beforeEach(() => {
  installFakeIntersectionObserver();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

function renderView(options: FakeHostOptions = {}): FakeHost {
  const host = createFakeHost({ fetch: anyProvider, preferences: KLIPY_PREFERENCES, ...options });
  render(GifSearchView, { props: { host } });
  return host;
}

/** The API host of every API request so far, in order. */
function apiHosts(host: FakeHost): string[] {
  return host.fetches
    .filter((request) => request.encoding === 'text')
    .map((request) => new URL(request.url).hostname);
}

async function firstTitle(name: string): Promise<string | null | undefined> {
  const grid = await screen.findByRole('list', { name });
  return within(grid).getAllByRole('listitem')[0]?.getAttribute('aria-label');
}

describe('GifSearchView with KLIPY as the Provider', () => {
  it('opens on KLIPY’s Trending GIFs and calls only KLIPY', async () => {
    const host = renderView();

    const grid = await screen.findByRole('list', { name: 'Trending GIFs' });

    expect(within(grid).getAllByRole('listitem')).toHaveLength(24);
    expect(await firstTitle('Trending GIFs')).toBe(KLIPY_FIRST_TITLE);
    expect(apiHosts(host)).toEqual(['api.klipy.com']);
  });

  it('shows the "Search KLIPY" heading and the "Powered by KLIPY" footer', async () => {
    renderView();

    await screen.findByRole('list', { name: 'Trending GIFs' });

    expect(screen.getByRole('heading', { name: 'Search KLIPY' })).toBeTruthy();
    expect(screen.getByText('Powered by KLIPY')).toBeTruthy();
    expect(screen.queryByText('Powered by GIPHY')).toBeNull();
  });

  it('searches KLIPY once the user pauses typing', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.typeQuery('happy dance');
    await vi.advanceTimersByTimeAsync(500);

    expect(await firstTitle('GIFs for “happy dance”')).toBe(
      'Little Girl Dancing Happy Dance in Sunglasses',
    );
    expect(apiHosts(host)).toEqual(['api.klipy.com', 'api.klipy.com']);
  });

  it('copies a KLIPY GIF through the same copier, named by its prefixed id', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.pressKey('Enter');

    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    const path = '/tmp/asyar-gif-klipy-6147978600688869.gif';
    expect(host.fetches.filter((request) => request.url === KLIPY_FIRST_ORIGINAL)).toEqual([
      { url: KLIPY_FIRST_ORIGINAL, encoding: 'base64', timeoutMs: undefined },
    ]);
    expect(host.spawns).toEqual([
      { program: '/usr/bin/base64', args: ['-D', '-o', path], stdin: TINY_GIF_BASE64 },
    ]);
    expect(host.clipboardWrites).toEqual([[path]]);
  });

  it('refuses a KLIPY GIF whose Original is over 10 MiB, without downloading it', async () => {
    const host = renderView();
    host.typeQuery('happy dance');
    await vi.advanceTimersByTimeAsync(500);
    const grid = await screen.findByRole('list', { name: 'GIFs for “happy dance”' });
    // Item 14 of the recorded search (over 10 MiB) sits in row 3, column 3 of the 6-wide grid.
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight'] as const) {
      host.pressKey(key);
    }
    await waitFor(() => {
      expect(within(grid).getAllByRole('listitem')[14]?.getAttribute('aria-current')).toBe('true');
    });

    host.pressKey('Enter');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This GIF is too large to copy (over 10 MiB). Pick another one.',
    );
    expect(host.spawns).toEqual([]);
  });

  it('names KLIPY when it sends something other than a GIF', async () => {
    const PNG_BASE64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const host = renderView({
      fetch: (request) =>
        request.url === KLIPY_FIRST_ORIGINAL
          ? { status: 200, ok: true, body: PNG_BASE64 }
          : anyProvider(request),
    });
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.pressKey('Enter');

    expect((await screen.findByRole('alert')).textContent).toBe(
      "KLIPY didn't send a GIF file, so nothing was copied.",
    );
    expect(host.clipboardWrites).toEqual([]);
  });
});

describe('GifSearchView without a key for the active Provider', () => {
  it.each([
    ['KLIPY', { provider: 'klipy', apiKey: GIPHY_KEY, klipyApiKey: '' }],
    ['GIPHY', { provider: 'giphy', apiKey: '', klipyApiKey: KLIPY_KEY }],
  ] as const)('asks for the %s key in the preferences and calls nothing', async (name, prefs) => {
    const host = renderView({ preferences: prefs });

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toBe(
      `Add your ${name} API key in GIF Search's extension preferences.`,
    );
    expect(apiHosts(host)).toEqual([]);
    expect(screen.getByText(`Powered by ${name}`)).toBeTruthy();
  });

  it('loads Trending once the user adds the key', async () => {
    const host = renderView({ preferences: { ...KLIPY_PREFERENCES, klipyApiKey: '' } });
    await screen.findByRole('alert');

    host.changePreferences({ klipyApiKey: KLIPY_KEY });

    expect(await firstTitle('Trending GIFs')).toBe(KLIPY_FIRST_TITLE);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('GifSearchView when the user switches Provider', () => {
  it('reloads Trending from the new Provider and switches the attribution', async () => {
    const host = renderView({ preferences: { ...KLIPY_PREFERENCES, provider: 'giphy' } });
    expect(await firstTitle('Trending GIFs')).toBe(GIPHY_FIRST_TITLE);
    expect(screen.queryByRole('heading')).toBeNull();

    host.changePreferences({ provider: 'klipy' });

    await waitFor(async () => {
      expect(await firstTitle('Trending GIFs')).toBe(KLIPY_FIRST_TITLE);
    });
    expect(screen.getByRole('heading', { name: 'Search KLIPY' })).toBeTruthy();
    expect(screen.getByText('Powered by KLIPY')).toBeTruthy();
    expect(apiHosts(host)).toEqual(['api.giphy.com', 'api.klipy.com']);
  });

  it('reruns the current search on the new Provider', async () => {
    const host = renderView();
    host.typeQuery('happy dance');
    await vi.advanceTimersByTimeAsync(500);
    await screen.findByRole('list', { name: 'GIFs for “happy dance”' });

    host.changePreferences({ provider: 'giphy' });

    await waitFor(async () => {
      expect(await firstTitle('GIFs for “happy dance”')).toBe(
        'Happy Sesame Street GIF by Muppet Wiki',
      );
    });
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('Powered by GIPHY')).toBeTruthy();
    const lastSearch = new URL(host.fetches.at(-1)?.url ?? '');
    expect(lastSearch.hostname).toBe('api.giphy.com');
    expect(lastSearch.searchParams.get('q')).toBe('happy dance');
  });

  it('never lets a late response from the old Provider replace the new one', async () => {
    let answerGiphy: (response: HttpResponse) => void = () => undefined;
    const host = renderView({
      preferences: { ...KLIPY_PREFERENCES, provider: 'giphy' },
      fetch: (request) =>
        request.url.startsWith('https://api.giphy.com/')
          ? new Promise((resolve) => {
              answerGiphy = resolve;
            })
          : anyProvider(request),
    });

    host.changePreferences({ provider: 'klipy' });
    expect(await firstTitle('Trending GIFs')).toBe(KLIPY_FIRST_TITLE);
    answerGiphy({ status: 200, ok: true, body: GIPHY_TRENDING_BODY });
    await vi.advanceTimersByTimeAsync(0);

    expect(await firstTitle('Trending GIFs')).toBe(KLIPY_FIRST_TITLE);
    expect(screen.getByText('Powered by KLIPY')).toBeTruthy();
  });

  it('reloads when the inactive Provider’s key changes, since any preference change reloads', async () => {
    const host = renderView();
    await screen.findByRole('list', { name: 'Trending GIFs' });

    host.changePreferences({ apiKey: 'another-giphy-key' });

    await waitFor(() => {
      expect(apiHosts(host)).toEqual(['api.klipy.com', 'api.klipy.com']);
    });
  });
});

describe('GifSearchView when KLIPY fails', () => {
  it.each([
    [
      'KLIPY rejects the key (HTTP 404)',
      () => ({ status: 404, ok: false, body: KLIPY_INVALID_KEY_BODY }),
      "KLIPY rejected your API key. Fix it in GIF Search's extension preferences.",
    ],
    [
      'KLIPY rate-limits the key',
      () => ({ status: 429, ok: false, body: '' }),
      'KLIPY is limiting requests right now. Try again later.',
    ],
    [
      'KLIPY is unreachable',
      () => Promise.reject(new HostError('network')),
      "Couldn't reach KLIPY. You may be offline, or the request failed or timed out.",
    ],
    [
      'the transport error quotes the URL, which holds the key',
      () =>
        Promise.reject(
          new Error(
            `error sending request for url (https://api.klipy.com/api/v1/${KLIPY_KEY}/gifs/trending)`,
          ),
        ),
      "Couldn't reach KLIPY. You may be offline, or the request failed or timed out.",
    ],
    [
      'KLIPY sends garbage',
      () => ({ status: 200, ok: true, body: '{"result":false}' }),
      "Couldn't load GIFs from KLIPY. Something went wrong on KLIPY's side.",
    ],
  ] satisfies [string, () => HttpResponse | Promise<HttpResponse>, string][])(
    'says so when %s, without showing or logging the key or URL',
    async (_label, failure, message) => {
      const consoleCalls = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
        vi.spyOn(console, method),
      );
      renderView({
        fetch: (request) => (request.encoding === 'text' ? failure() : anyProvider(request)),
      });

      const alert = await screen.findByRole('alert');

      expect(alert.textContent).toBe(message);
      expect(screen.queryByRole('list')).toBeNull();
      const logged = JSON.stringify(consoleCalls.flatMap((spy) => spy.mock.calls));
      for (const secret of [KLIPY_KEY, 'api.klipy.com']) {
        expect(document.body.innerHTML).not.toContain(secret);
        expect(logged).not.toContain(secret);
      }
    },
  );
});
