import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GifSearchView from './GifSearchView.svelte';
import type { NavigationKey } from './host/host';
import { createFakeHost, type FakeHost } from './testing/fakeHost';
import { installFakeIntersectionObserver } from './testing/fakeIntersectionObserver';
import { installFakeScrollIntoView, type FakeScrolling } from './testing/fakeScrollIntoView';
import { giphyFetch } from './testing/giphyFixtures';

// jsdom does no layout: fake the viewport and record scrolling.
let scrolling: FakeScrolling;
beforeEach(() => {
  installFakeIntersectionObserver();
  scrolling = installFakeScrollIntoView();
});

/** The element most recently scrolled into view. */
function lastScrolled(): Element | undefined {
  return scrolling.calls().at(-1)?.element;
}

async function openView(): Promise<{ host: FakeHost; tiles: HTMLElement[] }> {
  const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: 'test-key-123' } });
  render(GifSearchView, { props: { host } });
  const grid = await screen.findByRole('list', { name: 'Trending GIFs' });
  return { host, tiles: within(grid).getAllByRole('listitem') };
}

/** The indexes of the highlighted tiles. */
function selected(tiles: readonly HTMLElement[]): number[] {
  return tiles.flatMap((tile, index) =>
    tile.getAttribute('aria-current') === 'true' ? [index] : [],
  );
}

describe('GifSearchView selection', () => {
  it('selects the first GIF as soon as the grid shows and scrolls it into view', async () => {
    const { tiles } = await openView();

    expect(selected(tiles)).toEqual([0]);
    expect(scrolling.calls()).toEqual([{ element: tiles[0], options: { block: 'nearest' } }]);
  });

  it('lays the grid out in rows of 6, so Down moves to the tile below', async () => {
    const grid = (await openView()).tiles[0]?.parentElement;

    expect(grid?.style.getPropertyValue('--columns')).toBe('6');
  });

  it.each<[keys: NavigationKey[], to: number]>([
    [['ArrowRight'], 1],
    [['ArrowDown'], 6],
    [['ArrowDown', 'ArrowRight', 'ArrowRight'], 8],
    [['ArrowDown', 'ArrowDown', 'ArrowUp'], 6],
    [['ArrowRight', 'ArrowRight', 'ArrowLeft'], 1],
    // 24 GIFs in rows of 6: tile 23 is the bottom-right corner.
    [
      [
        'ArrowDown',
        'ArrowDown',
        'ArrowDown',
        'ArrowRight',
        'ArrowRight',
        'ArrowRight',
        'ArrowRight',
        'ArrowRight',
      ],
      23,
    ],
  ])('after %j the GIF at %i is highlighted and scrolled into view', async (keys, to) => {
    const { host, tiles } = await openView();

    keys.forEach((key) => {
      host.pressKey(key);
    });
    await tick();

    expect(selected(tiles)).toEqual([to]);
    expect(lastScrolled()).toBe(tiles[to]);
  });

  it.each<[label: string, keys: NavigationKey[], at: number]>([
    ['top edge', ['ArrowUp'], 0],
    ['left edge', ['ArrowLeft'], 0],
    [
      'right edge',
      ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'],
      5,
    ],
    ['bottom edge', ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'], 18],
  ])('stops at the %s', async (_label, keys, at) => {
    const { host, tiles } = await openView();

    keys.forEach((key) => {
      host.pressKey(key);
    });
    await tick();

    expect(selected(tiles)).toEqual([at]);
  });

  it('selects a GIF when its tile is clicked, and arrow keys continue from there', async () => {
    const { host, tiles } = await openView();

    await fireEvent.click(within(tiles[9] as HTMLElement).getByRole('button'));

    expect(selected(tiles)).toEqual([9]);
    expect(lastScrolled()).toBe(tiles[9]);

    host.pressKey('ArrowUp');
    await tick();

    expect(selected(tiles)).toEqual([3]);
  });

  it('ignores arrow keys pressed while Trending is still loading', async () => {
    let answerTrending = (): void => undefined;
    const host = createFakeHost({
      preferences: { apiKey: 'test-key-123' },
      fetch: (request) =>
        request.encoding === 'base64'
          ? giphyFetch(request)
          : new Promise((resolve) => {
              answerTrending = () => {
                resolve(giphyFetch(request));
              };
            }),
    });
    render(GifSearchView, { props: { host } });
    await tick();

    host.pressKey('ArrowDown');
    host.pressKey('ArrowRight');
    answerTrending();
    const grid = await screen.findByRole('list', { name: 'Trending GIFs' });

    expect(selected(within(grid).getAllByRole('listitem'))).toEqual([0]);
  });

  it('ignores arrow keys when there are no GIFs to select', async () => {
    const host = createFakeHost({ fetch: () => ({ status: 401, ok: false, body: '' }) });
    render(GifSearchView, { props: { host } });
    await screen.findByRole('alert');

    host.pressKey('ArrowRight');
    await tick();

    expect(screen.queryByRole('listitem')).toBeNull();
    expect(scrolling.calls()).toEqual([]);
  });

  it('selects the first GIF again when new GIFs replace the grid', async () => {
    const { host, tiles } = await openView();
    host.pressKey('ArrowDown');
    host.pressKey('ArrowRight');
    await tick();
    expect(selected(tiles)).toEqual([7]);

    // A preference change reloads Trending.
    host.changePreferences({ rating: 'g' });
    await waitFor(() => {
      expect(screen.getByRole('list', { name: 'Trending GIFs' })).not.toBe(tiles[0]?.parentElement);
    });
    const newTiles = within(screen.getByRole('list', { name: 'Trending GIFs' })).getAllByRole(
      'listitem',
    );

    expect(selected(newTiles)).toEqual([0]);
    expect(lastScrolled()).toBe(newTiles[0]);
  });

  it('selects the first GIF again when a search’s GIFs replace the grid', async () => {
    const { host, tiles } = await openView();
    host.pressKey('ArrowDown');
    host.pressKey('ArrowRight');
    await tick();
    expect(selected(tiles)).toEqual([7]);

    // Fake only the search debounce; testing-library polls with setInterval.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      host.typeQuery('happy dance');
      await vi.advanceTimersByTimeAsync(500);
    } finally {
      vi.useRealTimers();
    }
    const searchGrid = await screen.findByRole('list', { name: 'GIFs for “happy dance”' });
    const searchTiles = within(searchGrid).getAllByRole('listitem');

    expect(searchTiles[0]?.getAttribute('aria-label')).toBe(
      'Happy Sesame Street GIF by Muppet Wiki',
    );
    expect(selected(searchTiles)).toEqual([0]);
    expect(lastScrolled()).toBe(searchTiles[0]);
  });

  it('does not move the selection on Enter', async () => {
    const { host, tiles } = await openView();
    host.pressKey('ArrowRight');

    host.pressKey('Enter');
    await tick();

    expect(selected(tiles)).toEqual([1]);
  });
});
