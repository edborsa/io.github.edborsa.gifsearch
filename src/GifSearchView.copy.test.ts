import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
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

const API_KEY = 'test-key-123';

/** The first two Trending GIFs in the recorded response, and the first one's Original. */
const FIRST_ID = 'cTQlVCRG9xdpS';
const SECOND_ID = 'UuzwffmvtBNGjYyEUe';
const FIRST_ORIGINAL =
  'https://media2.giphy.com/media/v1.Y2lkPWE2NjA2ZjZmZDhwdW41dmN3NHY1ZTB0dngxMW40eWFxczdzOXBlOTB5NDg1NHAwdyZlcD12MV9naWZzX3RyZW5kaW5nJmN0PWc/cTQlVCRG9xdpS/giphy.gif';

/** The recorded Trending GIF whose Original is 10,524,704 bytes: over the 10 MiB cap. */
const TOO_LARGE_INDEX = 21;

/** A 1×1 PNG as base64: binary, but not a GIF. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const MESSAGES = {
  unsafeId: "This GIF can't be copied: GIPHY sent an id that isn't a safe file name.",
  tooLarge: 'This GIF is too large to copy (over 10 MiB). Pick another one.',
  download: "Couldn't download the GIF. You may be offline, or the download failed or timed out.",
  downloadUnknownSize:
    "Couldn't download the GIF. It may be over Asyar's 10 MiB limit, or you may be offline, or the download failed or timed out.",
  notAGif: "GIPHY didn't send a GIF file, so nothing was copied.",
  write: "Couldn't save the GIF to a temporary file, so nothing was copied.",
  clipboard: "Couldn't put the GIF on the clipboard.",
};

beforeEach(() => {
  installFakeIntersectionObserver();
});

async function openView(
  options: FakeHostOptions = {},
): Promise<{ host: FakeHost; tiles: HTMLElement[] }> {
  const host = createFakeHost({ fetch: giphyFetch, preferences: { apiKey: API_KEY }, ...options });
  render(GifSearchView, { props: { host } });
  const grid = await screen.findByRole('list', { name: 'Trending GIFs' });
  return { host, tiles: within(grid).getAllByRole('listitem') };
}

function isOriginal(request: FakeFetch): boolean {
  return request.encoding === 'base64' && request.url.endsWith('/giphy.gif');
}

/** The Original downloads the copies made (Thumbnails are base64 fetches too). */
function originalFetches(host: FakeHost): string[] {
  return host.fetches.filter(isOriginal).map((request) => request.url);
}

/** Answers like `giphyFetch`, except that the first Original download gets `answer`. */
function firstOriginal(answer: () => HttpResponse): (request: FakeFetch) => HttpResponse {
  let answered = false;
  return (request) => {
    if (!isOriginal(request) || answered) return giphyFetch(request);
    answered = true;
    return answer();
  };
}

/** Answers like `giphyFetch`, but with the first Trending GIF's recorded fields changed. */
function trendingWithFirst(
  change: (gif: { id: string; images: { original: Record<string, unknown> } }) => void,
): (request: FakeFetch) => HttpResponse {
  const trending = JSON.parse(GIPHY_TRENDING_BODY) as {
    data: { id: string; images: { original: Record<string, unknown> } }[];
  };
  change(trending.data[0] as (typeof trending.data)[0]);
  const body = JSON.stringify(trending);
  return (request) =>
    request.url.includes('/v1/gifs/trending?')
      ? { status: 200, ok: true, body }
      : giphyFetch(request);
}

async function click(tile: HTMLElement | undefined): Promise<void> {
  await fireEvent.click(within(tile as HTMLElement).getByRole('button'));
}

describe('GifSearchView copy', () => {
  it('copies the selected GIF as a file on Enter, then confirms and hides the launcher', async () => {
    const { host } = await openView();

    host.pressKey('Enter');

    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    expect(originalFetches(host)).toEqual([FIRST_ORIGINAL]);
    expect(host.spawns).toEqual([
      {
        program: '/usr/bin/base64',
        args: ['-D', '-o', `/tmp/asyar-gif-${FIRST_ID}.gif`],
        stdin: TINY_GIF_BASE64,
      },
    ]);
    expect(host.clipboardWrites).toEqual([[`/tmp/asyar-gif-${FIRST_ID}.gif`]]);
    expect(host.launcherHides).toBe(1);
  });

  it('selects and copies a GIF when its tile is clicked', async () => {
    const { host, tiles } = await openView();

    await click(tiles[1]);

    expect(tiles[1]?.getAttribute('aria-current')).toBe('true');
    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    expect(host.spawns.map((spawn) => spawn.args)).toEqual([
      ['-D', '-o', `/tmp/asyar-gif-${SECOND_ID}.gif`],
    ]);
    expect(host.clipboardWrites).toEqual([[`/tmp/asyar-gif-${SECOND_ID}.gif`]]);
  });

  it('shows "Copying…" while the Original downloads and ignores repeated Enter and clicks', async () => {
    const held: (() => void)[] = [];
    const { host, tiles } = await openView({
      fetch: (request) =>
        isOriginal(request)
          ? new Promise((resolve) => {
              held.push(() => {
                resolve(giphyFetch(request));
              });
            })
          : giphyFetch(request),
    });

    host.pressKey('Enter');
    expect((await screen.findByRole('status')).textContent).toBe('Copying…');
    host.pressKey('Enter');
    await click(tiles[1]);
    held.forEach((answer) => {
      answer();
    });

    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    expect(originalFetches(host)).toEqual([FIRST_ORIGINAL]);
    expect(host.spawns).toHaveLength(1);
    expect(tiles[0]?.getAttribute('aria-current')).toBe('true');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('still hides the launcher when the "Copied" HUD fails, since the GIF is on the clipboard', async () => {
    const { host } = await openView({
      showHud: () => Promise.reject(new HostError('feedback')),
    });

    host.pressKey('Enter');

    await waitFor(() => {
      expect(host.launcherHides).toBe(1);
    });
    expect(host.clipboardWrites).toEqual([[`/tmp/asyar-gif-${FIRST_ID}.gif`]]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['exactly 10 MiB', { size: '10485760' }],
    ['of unknown size', { size: undefined }],
  ])('copies an Original %s', async (_label, fields) => {
    const { host } = await openView({
      fetch: trendingWithFirst((gif) => {
        Object.assign(gif.images.original, fields);
      }),
    });

    host.pressKey('Enter');

    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    expect(host.clipboardWrites).toEqual([[`/tmp/asyar-gif-${FIRST_ID}.gif`]]);
  });
});

describe('GifSearchView copy failures', () => {
  /** Fails, shows `message`, then copies the next GIF fine: the view stays usable. */
  async function expectFailureThenRecovery(host: FakeHost, tiles: HTMLElement[], message: string) {
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    expect(alert.textContent).not.toContain(API_KEY);
    expect(host.huds).toEqual([]);
    expect(host.launcherHides).toBe(0);
    expect(screen.queryByRole('status')).toBeNull();

    await click(tiles[1]);

    await waitFor(() => {
      expect(host.huds).toEqual(['Copied']);
    });
    expect(host.clipboardWrites.at(-1)).toEqual([`/tmp/asyar-gif-${SECOND_ID}.gif`]);
    expect(screen.queryByRole('alert')).toBeNull();
  }

  it.each(['../../etc/passwd', 'abc.gif', 'a b'])(
    'refuses a GIF whose id %j is not a safe file name, before downloading anything',
    async (id) => {
      const { host, tiles } = await openView({
        fetch: trendingWithFirst((gif) => {
          gif.id = id;
        }),
      });

      host.pressKey('Enter');

      await expectFailureThenRecovery(host, tiles, MESSAGES.unsafeId);
      expect(originalFetches(host)).toHaveLength(1);
      expect(host.spawns).toHaveLength(1);
    },
  );

  it('refuses an Original over 10 MiB, before downloading or spawning anything', async () => {
    const { host, tiles } = await openView();

    await click(tiles[TOO_LARGE_INDEX]);

    await expectFailureThenRecovery(host, tiles, MESSAGES.tooLarge);
    expect(originalFetches(host)).toHaveLength(1);
    expect(host.spawns).toHaveLength(1);
  });

  it.each<[label: string, answer: () => HttpResponse, message: string]>([
    [
      'the download fails',
      () => {
        throw new HostError('network');
      },
      MESSAGES.download,
    ],
    [
      'the download times out',
      () => {
        throw new HostError('timeout');
      },
      MESSAGES.download,
    ],
    ['GIPHY answers 404', () => ({ status: 404, ok: false, body: '' }), MESSAGES.download],
    [
      'GIPHY answers with text',
      () => {
        throw new HostError('unexpected-body');
      },
      MESSAGES.notAGif,
    ],
    ['GIPHY sends a PNG', () => ({ status: 200, ok: true, body: PNG_BASE64 }), MESSAGES.notAGif],
    ['GIPHY sends an empty body', () => ({ status: 200, ok: true, body: '' }), MESSAGES.notAGif],
  ])('shows a message and spawns nothing when %s', async (_label, answer, message) => {
    const { host, tiles } = await openView({ fetch: firstOriginal(answer) });

    host.pressKey('Enter');

    await expectFailureThenRecovery(host, tiles, message);
    expect(host.spawns).toHaveLength(1);
  });

  it.each<[label: string, answer: () => HttpResponse]>([
    [
      'fails',
      () => {
        throw new HostError('network');
      },
    ],
    ['gets a 404', () => ({ status: 404, ok: false, body: '' })],
  ])(
    'says the GIF may be over 10 MiB when the download of an Original of unknown size %s',
    async (_label, answer) => {
      let downloads = 0;
      const unknownSize = trendingWithFirst((gif) => {
        gif.images.original['size'] = undefined;
      });
      const { host, tiles } = await openView({
        fetch: (request) => {
          if (!isOriginal(request) || downloads++ > 0) return unknownSize(request);
          return answer();
        },
      });

      host.pressKey('Enter');

      await expectFailureThenRecovery(host, tiles, MESSAGES.downloadUnknownSize);
      expect(host.spawns).toHaveLength(1);
    },
  );

  it.each<[label: string, spawn: FakeHostOptions['spawn']]>([
    ['base64 exits non-zero', () => ({ exitCode: 1, stdout: [], stderr: ['No such file'] })],
    ['base64 reports no exit code', () => ({ exitCode: undefined, stdout: [], stderr: [] })],
    ['base64 fails to start', () => Promise.reject(new HostError('spawn'))],
    ['the user denies base64', () => Promise.reject(new HostError('permission'))],
  ])('shows a message and writes no clipboard item when %s', async (_label, spawn) => {
    let failed = false;
    const { host, tiles } = await openView({
      spawn: (request) => {
        if (failed) return { exitCode: 0, stdout: [], stderr: [] };
        failed = true;
        return (spawn as NonNullable<typeof spawn>)(request);
      },
    });

    host.pressKey('Enter');

    await expectFailureThenRecovery(host, tiles, MESSAGES.write);
    expect(host.clipboardWrites).toHaveLength(1);
  });

  it('shows a message when the clipboard write fails', async () => {
    let failed = false;
    const { host, tiles } = await openView({
      writeClipboardFiles: () => {
        if (failed) return;
        failed = true;
        throw new HostError('clipboard');
      },
    });

    host.pressKey('Enter');

    await expectFailureThenRecovery(host, tiles, MESSAGES.clipboard);
  });
});
