import { describe, expect, it } from 'vitest';
import { HostError } from '../host/host';
import { DEFAULT_PREFERENCES } from '../preferences';
import { createFakeHost } from './fakeHost';

const OK = { status: 200, ok: true, body: '{}' };

describe('createFakeHost', () => {
  it('serves fetches from the handler and records them', async () => {
    const host = createFakeHost({ fetch: (request) => ({ ...OK, body: request.url }) });

    await expect(host.fetchText('https://a.test/x', { timeoutMs: 5 })).resolves.toEqual({
      ...OK,
      body: 'https://a.test/x',
    });
    await host.fetchBase64('https://a.test/y', { timeoutMs: 7 });

    expect(host.fetches).toEqual([
      { url: 'https://a.test/x', encoding: 'text', timeoutMs: 5 },
      { url: 'https://a.test/y', encoding: 'base64', timeoutMs: 7 },
    ]);
  });

  it('rejects fetches nobody set up, so a missing fixture fails loudly', async () => {
    await expect(createFakeHost().fetchText('https://a.test/')).rejects.toThrow(
      'fake host: no fetch handler for https://a.test/',
    );
  });

  it('records clipboard writes and spawns, and runs their handlers', async () => {
    const host = createFakeHost({
      spawn: () => ({ exitCode: 1, stdout: [], stderr: ['bad'] }),
      writeClipboardFiles: () => Promise.reject(new HostError('clipboard')),
    });

    const request = { program: '/usr/bin/base64', args: ['-D'], stdin: 'R0lG' };
    await expect(host.spawn(request)).resolves.toEqual({
      exitCode: 1,
      stdout: [],
      stderr: ['bad'],
    });
    await expect(host.writeClipboardFiles(['/tmp/a.gif'])).rejects.toThrow(HostError);

    expect(host.spawns).toEqual([request]);
    expect(host.clipboardWrites).toEqual([['/tmp/a.gif']]);
  });

  it('succeeds by default for spawns, clipboard writes and the HUD', async () => {
    const host = createFakeHost();

    await expect(host.spawn({ program: '/bin/true', args: [], stdin: '' })).resolves.toEqual({
      exitCode: 0,
      stdout: [],
      stderr: [],
    });
    await expect(host.writeClipboardFiles(['/tmp/a.gif'])).resolves.toBeUndefined();
    await expect(host.showHud('Copied')).resolves.toBeUndefined();

    expect(host.huds).toEqual(['Copied']);
  });

  it('counts a launcher hide for every hideLauncher call and every HUD, as Asyar does', async () => {
    const host = createFakeHost();

    host.hideLauncher();
    expect(host.launcherHides).toBe(1);
    await host.showHud('Copied');
    expect(host.launcherHides).toBe(2);
  });

  it('delivers search text and keys to current subscribers only', () => {
    const host = createFakeHost();
    const queries: string[] = [];
    const keys: string[] = [];
    const stopSearch = host.onSearch((query) => queries.push(query));
    const stopKeys = host.onKey((key) => keys.push(key));

    host.typeQuery('cats');
    host.pressKey('ArrowRight');
    stopSearch();
    stopKeys();
    host.typeQuery('dogs');
    host.pressKey('Enter');

    expect(queries).toEqual(['cats']);
    expect(keys).toEqual(['ArrowRight']);
  });

  it('starts from the given preferences and announces changes', () => {
    const host = createFakeHost({ preferences: { apiKey: 'k' } });
    const seen: unknown[] = [];
    const stop = host.onPreferencesChanged((preferences) => seen.push(preferences));

    expect(host.getPreferences()).toEqual({ ...DEFAULT_PREFERENCES, apiKey: 'k' });
    host.changePreferences({ rating: 'g' });
    stop();
    host.changePreferences({ rating: 'r' });

    expect(seen).toEqual([{ ...DEFAULT_PREFERENCES, apiKey: 'k', rating: 'g' }]);
    expect(host.getPreferences().rating).toBe('r');
  });
});
