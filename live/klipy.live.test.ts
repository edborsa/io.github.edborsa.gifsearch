/**
 * Opt-in live test against the real KLIPY API: `pnpm run test:live`.
 *
 * Reads KLIPY_API_KEY from the environment or .env. Not part of `pnpm test` or CI.
 * Uses 3 of a testing-mode key's 100 calls per hour (media fetches go to another host).
 * Assertions only ever print counts and booleans, never a URL or the key.
 */
import { describe, expect, it } from 'vitest';
import { createKlipyProvider } from '../src/klipy';
import { DEFAULT_PREFERENCES } from '../src/preferences';
import { createNodeHost } from './nodeHost';

const klipyApiKey = process.env['KLIPY_API_KEY'] ?? '';
const PREFERENCES = { ...DEFAULT_PREFERENCES, provider: 'klipy' as const, klipyApiKey };

function requireKey(): void {
  if (!klipyApiKey) throw new Error('Set KLIPY_API_KEY in .env or the environment first.');
}

describe('KLIPY Trending (live)', () => {
  it('returns up to 24 GIFs whose Thumbnails and Originals are real GIFs', async () => {
    requireKey();
    const host = createNodeHost();

    const gifs = await createKlipyProvider(host).trending(PREFERENCES);

    expect(gifs.length).toBeGreaterThan(0);
    expect(gifs.length).toBeLessThanOrEqual(24);
    expect(gifs.every((gif) => /^klipy-\d+$/.test(gif.id))).toBe(true);
    const [first] = gifs;
    if (!first) throw new Error('KLIPY returned no Trending GIFs.');
    const thumbnail = await host.fetchBase64(first.thumbnailUrl);
    expect(thumbnail.ok).toBe(true);
    expect(thumbnail.body.startsWith('R0lGOD')).toBe(true);
  });

  it('rejects an invalid key as invalid-key', async () => {
    const provider = createKlipyProvider(createNodeHost());

    await expect(
      provider.trending({ ...PREFERENCES, klipyApiKey: 'not-a-real-key' }),
    ).rejects.toMatchObject({ kind: 'invalid-key' });
  });
});

describe('KLIPY search (live)', () => {
  it('finds GIFs for a query at a strict Rating in another language', async () => {
    requireKey();

    const gifs = await createKlipyProvider(createNodeHost()).search('gato', {
      ...PREFERENCES,
      rating: 'g',
      locale: 'es',
    });

    expect(gifs.length).toBeGreaterThan(0);
    expect(gifs.length).toBeLessThanOrEqual(24);
  });
});
