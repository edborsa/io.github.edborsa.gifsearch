import type {
  ClipboardHistoryItem,
  Extension,
  INetworkService,
  NetworkResponse,
  RequestOptions,
  ShellChunk,
  SpawnParams,
} from 'asyar-sdk/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../manifest.json';
import { DEFAULT_PREFERENCES } from '../preferences';
import { ExtensionContext, extensionBridge, fakeSdk } from '../testing/fakeSdk';
import { HostError } from './host';
import { createSdkHost, startView } from './sdkView';

vi.mock('asyar-sdk/view', () => import('../testing/fakeSdk'));

const API_URL = 'https://api.giphy.com/v1/gifs/trending?api_key=SECRET-KEY';

function response(overrides: Partial<NetworkResponse> = {}): NetworkResponse {
  return {
    status: 200,
    statusText: 'OK',
    ok: true,
    headers: { 'content-type': 'application/json' },
    body: '{"data":[]}',
    ...overrides,
  };
}

function withNetwork(fetch: INetworkService['fetch']) {
  const context = new ExtensionContext();
  const calls: { url: string; options: RequestOptions | undefined }[] = [];
  context.services.set('network', {
    fetch: (url: string, options?: RequestOptions) => {
      calls.push({ url, options });
      return fetch(url, options);
    },
  });
  return { host: createSdkHost(context), calls };
}

function sdkError(code: string, message = `failed: ${API_URL}`): Error {
  return Object.assign(new Error(message), { code });
}

beforeEach(() => {
  fakeSdk.reset();
});

describe('fetchText', () => {
  it('GETs the URL through Asyar with a timeout under the 10 s IPC limit', async () => {
    const { host, calls } = withNetwork(() => Promise.resolve(response()));

    await expect(host.fetchText(API_URL)).resolves.toEqual({
      status: 200,
      ok: true,
      body: '{"data":[]}',
    });
    await host.fetchText(API_URL, { timeoutMs: 2000 });

    expect(calls).toEqual([
      { url: API_URL, options: { method: 'GET', timeout: 9000 } },
      { url: API_URL, options: { method: 'GET', timeout: 2000 } },
    ]);
  });

  it('resolves HTTP errors so callers can read the status', async () => {
    const { host } = withNetwork(() =>
      Promise.resolve(response({ status: 401, ok: false, body: '{"message":"Unauthorized"}' })),
    );

    await expect(host.fetchText(API_URL)).resolves.toMatchObject({ status: 401, ok: false });
  });

  it.each([
    ['an IPC timeout', sdkError('IPC_TIMEOUT'), 'timeout'],
    ['a denied permission', sdkError('PERMISSION_DENIED'), 'permission'],
    ['a permission awaiting consent', sdkError('PERMISSION_CONSENT_REQUIRED'), 'permission'],
    ['a transport failure', sdkError('UNKNOWN_ERROR'), 'network'],
    ['an error without a code', new Error(`boom ${API_URL}`), 'network'],
  ])('turns %s into a HostError that hides the URL', async (_label, failure, kind) => {
    const { host } = withNetwork(() => Promise.reject(failure));

    const error = await host.fetchText(API_URL).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HostError);
    expect(error).toMatchObject({ kind });
    expect((error as Error).message).not.toContain('SECRET-KEY');
  });

  it('turns a failure that is not an Error into a network HostError', async () => {
    // Deliberately not an Error: the adapter must cope with anything the SDK throws.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    const { host } = withNetwork(() => Promise.reject(`boom ${API_URL}`));

    await expect(host.fetchText(API_URL)).rejects.toThrow(new HostError('network'));
  });

  it('turns a missing network service into a HostError', async () => {
    const host = createSdkHost(new ExtensionContext());

    await expect(host.fetchText(API_URL)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('fetchBase64', () => {
  const GIF_URL = 'https://media.giphy.com/media/abc/giphy.gif';

  it('returns the base64 body Asyar sends for binary content', async () => {
    const { host } = withNetwork(() =>
      Promise.resolve(response({ headers: { 'content-type': 'image/gif' }, body: 'R0lGODlh' })),
    );

    await expect(host.fetchBase64(GIF_URL)).resolves.toEqual({
      status: 200,
      ok: true,
      body: 'R0lGODlh',
    });
  });

  it.each(['image/gif', 'video/mp4', 'audio/mpeg', 'application/octet-stream'])(
    'accepts %s as binary',
    async (contentType) => {
      const { host } = withNetwork(() =>
        Promise.resolve(response({ headers: { 'content-type': contentType }, body: 'AAAA' })),
      );

      await expect(host.fetchBase64(GIF_URL)).resolves.toMatchObject({ body: 'AAAA' });
    },
  );

  it.each([
    ['a text content type', { 'content-type': 'text/html; charset=utf-8' }],
    ['no content type', {}],
  ])('rejects a successful response with %s, whose body is not base64', async (_label, headers) => {
    const { host } = withNetwork(() => Promise.resolve(response({ headers, body: '<html>' })));

    await expect(host.fetchBase64(GIF_URL)).rejects.toMatchObject({ kind: 'unexpected-body' });
  });

  it('resolves HTTP errors whatever their body', async () => {
    const { host } = withNetwork(() =>
      Promise.resolve(
        response({ status: 404, ok: false, headers: { 'content-type': 'text/html' } }),
      ),
    );

    await expect(host.fetchBase64(GIF_URL)).resolves.toMatchObject({ status: 404, ok: false });
  });

  it('turns transport failures into HostErrors', async () => {
    const { host } = withNetwork(() => Promise.reject(sdkError('IPC_TIMEOUT')));

    await expect(host.fetchBase64(GIF_URL)).rejects.toMatchObject({ kind: 'timeout' });
  });
});

describe('writeClipboardFiles', () => {
  it('writes a files item whose content is the JSON list of paths', async () => {
    const context = new ExtensionContext();
    const items: ClipboardHistoryItem[] = [];
    context.services.set('clipboard', {
      writeToClipboard: (item: ClipboardHistoryItem) => {
        items.push(item);
        return Promise.resolve();
      },
    });

    await createSdkHost(context).writeClipboardFiles(['/tmp/asyar-gif/abc.gif']);

    expect(items).toEqual([
      {
        id: expect.any(String) as string,
        type: 'files',
        content: '["/tmp/asyar-gif/abc.gif"]',
        createdAt: expect.any(Number) as number,
        favorite: false,
      },
    ]);
  });

  it('turns a failed write into a HostError', async () => {
    const context = new ExtensionContext();
    context.services.set('clipboard', {
      writeToClipboard: () => Promise.reject(sdkError('UNKNOWN_ERROR')),
    });

    await expect(createSdkHost(context).writeClipboardFiles(['/tmp/a.gif'])).rejects.toMatchObject({
      kind: 'clipboard',
    });
  });
});

describe('spawn', () => {
  const REQUEST = {
    program: '/usr/bin/base64',
    args: ['-D', '-o', '/tmp/asyar-gif/abc.gif'],
    stdin: 'R0lGODlh',
  };

  interface ShellCallbacks {
    chunk?: (chunk: ShellChunk) => void;
    done?: (exitCode?: number) => void;
    error?: (error: { code: string; message: string }) => void;
  }

  function fakeShell() {
    const spawned: SpawnParams[] = [];
    const callbacks: ShellCallbacks = {};
    let aborts = 0;
    const handle = {
      spawnId: 'spawn-1',
      onChunk: (cb: ShellCallbacks['chunk']) => (callbacks.chunk = cb),
      onDone: (cb: ShellCallbacks['done']) => (callbacks.done = cb),
      onError: (cb: ShellCallbacks['error']) => (callbacks.error = cb),
      abort: () => (aborts += 1),
    };
    const context = new ExtensionContext();
    context.services.set('shell', {
      spawn: (params: SpawnParams) => {
        spawned.push(params);
        return handle;
      },
    });
    return { host: createSdkHost(context), spawned, callbacks, aborts: () => aborts };
  }

  it('runs the program quietly in the background and collects its output', async () => {
    const { host, spawned, callbacks } = fakeShell();

    const result = host.spawn(REQUEST);
    callbacks.chunk?.({ stream: 'stdout', data: 'out' });
    callbacks.chunk?.({ stream: 'stderr', data: 'warn' });
    callbacks.done?.(0);

    await expect(result).resolves.toEqual({ exitCode: 0, stdout: ['out'], stderr: ['warn'] });
    expect(spawned).toEqual([{ ...REQUEST, background: true }]);
  });

  it('resolves a non-zero exit, which the caller judges', async () => {
    const { host, callbacks } = fakeShell();

    const result = host.spawn(REQUEST);
    callbacks.done?.(1);

    await expect(result).resolves.toMatchObject({ exitCode: 1 });
  });

  it.each([
    ['PERMISSION_DENIED', 'permission'],
    ['SPAWN_FAILED', 'spawn'],
    ['NOT_FOUND', 'spawn'],
  ])('turns a %s error into a HostError of kind %s', async (code, kind) => {
    const { host, callbacks } = fakeShell();

    const result = host.spawn(REQUEST);
    callbacks.error?.({ code, message: 'nope' });

    await expect(result).rejects.toMatchObject({ kind });
  });

  it('aborts a process that runs past its timeout, and ignores it afterwards', async () => {
    vi.useFakeTimers();
    const { host, callbacks, aborts } = fakeShell();

    const settled = expect(host.spawn({ ...REQUEST, timeoutMs: 500 })).rejects.toMatchObject({
      kind: 'timeout',
    });
    await vi.advanceTimersByTimeAsync(500);
    callbacks.done?.(0);

    await settled;
    expect(aborts()).toBe(1);
    vi.useRealTimers();
  });

  it('defaults to a 15 s timeout', async () => {
    vi.useFakeTimers();
    const { host } = fakeShell();

    const settled = expect(host.spawn(REQUEST)).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(14_999);
    await vi.advanceTimersByTimeAsync(1);

    await settled;
    vi.useRealTimers();
  });

  it('turns a spawn that throws into a HostError', async () => {
    const context = new ExtensionContext();
    context.services.set('shell', {
      spawn: () => {
        throw sdkError('PERMISSION_DENIED');
      },
    });

    await expect(createSdkHost(context).spawn(REQUEST)).rejects.toMatchObject({
      kind: 'permission',
    });
  });
});

describe('preferences', () => {
  it('reads the current values on every call', () => {
    const context = new ExtensionContext();
    const host = createSdkHost(context);

    expect(host.getPreferences()).toEqual(DEFAULT_PREFERENCES);
    context.pushPreferences({ provider: 'klipy', klipyApiKey: 'k', rating: 'g', locale: 'de' });
    expect(host.getPreferences()).toEqual({
      ...DEFAULT_PREFERENCES,
      provider: 'klipy',
      klipyApiKey: 'k',
      rating: 'g',
      locale: 'de',
    });
  });

  it('announces changes with the new values until unsubscribed', () => {
    const context = new ExtensionContext();
    const seen: unknown[] = [];
    const stop = createSdkHost(context).onPreferencesChanged((p) => seen.push(p));

    context.pushPreferences({ apiKey: 'k', rating: 'r' });
    stop();
    context.pushPreferences({ apiKey: 'k', rating: 'g' });

    expect(seen).toEqual([{ ...DEFAULT_PREFERENCES, apiKey: 'k', rating: 'r' }]);
  });
});

describe('onSearch', () => {
  it('forwards the search-bar text until unsubscribed', () => {
    const queries: string[] = [];
    const stop = createSdkHost(new ExtensionContext()).onSearch((q) => queries.push(q));

    fakeSdk.emitSearch('cats');
    stop();
    fakeSdk.emitSearch('dogs');

    expect(queries).toEqual(['cats']);
  });
});

describe('onKey', () => {
  function pressNative(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
    window.dispatchEvent(event);
    return event;
  }

  it('forwards plain navigation keys from the search bar', () => {
    const keys: string[] = [];
    createSdkHost(new ExtensionContext()).onKey((key) => keys.push(key));

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab']) {
      fakeSdk.emitKey(key);
    }
    fakeSdk.emitKey('Enter', { metaKey: true });
    fakeSdk.emitKey('Enter', { ctrlKey: true });
    fakeSdk.emitKey('Enter', { altKey: true });

    expect(keys).toEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']);
  });

  it('forwards navigation keys pressed inside the view, and keeps the page from scrolling', () => {
    const keys: string[] = [];
    createSdkHost(new ExtensionContext()).onKey((key) => keys.push(key));

    const arrow = pressNative('ArrowDown');
    const letter = pressNative('a');
    const shortcut = pressNative('ArrowDown', { metaKey: true });

    expect(keys).toEqual(['ArrowDown']);
    expect(arrow.defaultPrevented).toBe(true);
    expect(letter.defaultPrevented).toBe(false);
    expect(shortcut.defaultPrevented).toBe(false);
  });

  it('stops forwarding both kinds after unsubscribing', () => {
    const keys: string[] = [];
    const stop = createSdkHost(new ExtensionContext()).onKey((key) => keys.push(key));

    stop();
    fakeSdk.emitKey('Enter');
    pressNative('Enter');

    expect(keys).toEqual([]);
  });
});

describe('feedback and window', () => {
  it('shows a HUD through the feedback service', async () => {
    const context = new ExtensionContext();
    const huds: string[] = [];
    context.services.set('feedback', {
      showHUD: (title: string) => {
        huds.push(title);
        return Promise.resolve();
      },
    });

    await createSdkHost(context).showHud('Copied');

    expect(huds).toEqual(['Copied']);
  });

  it('turns a failed HUD into a HostError', async () => {
    const context = new ExtensionContext();
    context.services.set('feedback', { showHUD: () => Promise.reject(new Error('no')) });

    await expect(createSdkHost(context).showHud('Copied')).rejects.toMatchObject({
      kind: 'feedback',
    });
  });

  it('hides the launcher', () => {
    const context = new ExtensionContext();

    createSdkHost(context).hideLauncher();

    expect(context.launcherHides).toBe(1);
  });
});

describe('startView', () => {
  it('registers the extension under its manifest id', () => {
    startView();

    expect(ExtensionContext.created.map((context) => context.extensionId)).toEqual([manifest.id]);
    expect(extensionBridge.manifests).toEqual([manifest]);
    expect(extensionBridge.implementations.map((entry) => entry.id)).toEqual([manifest.id]);
  });

  it('opens the GIF Search view when Asyar runs the search command', async () => {
    startView();
    const navigations: string[] = [];
    ExtensionContext.created[0]?.services.set('extensions', {
      navigateToView: (path: string) => navigations.push(path),
    });
    const implementation = extensionBridge.implementations[0]?.implementation as Extension;

    await expect(implementation.executeCommand('search')).resolves.toEqual({
      type: 'view',
      viewPath: 'io.github.edborsa.gifsearch/GifSearchView',
    });
    await expect(implementation.executeCommand('other')).resolves.toBeUndefined();
    expect(navigations).toEqual(['io.github.edborsa.gifsearch/GifSearchView']);
  });

  it('returns a host wired to the registered context', () => {
    const host = startView();

    host.hideLauncher();

    expect(ExtensionContext.created[0]?.launcherHides).toBe(1);
  });
});
