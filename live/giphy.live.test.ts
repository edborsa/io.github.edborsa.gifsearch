/**
 * Opt-in live test against the real GIPHY API: `pnpm run test:live`.
 *
 * Reads GIPHY_API_KEY from the environment or .env. Not part of `pnpm test` or CI.
 * Uses 4 of a beta key's 100 calls per hour. Assertions only ever print counts
 * and booleans, never a URL or the key.
 */
import { describe, expect, it } from 'vitest';
import { createGiphyProvider } from '../src/giphy';
import { DEFAULT_PREFERENCES } from '../src/preferences';
import { createNodeHost } from './nodeHost';

const apiKey = process.env['GIPHY_API_KEY'] ?? '';

describe('GIPHY Trending (live)', () => {
  it('returns up to 24 GIFs whose Thumbnails are real GIFs', async () => {
    if (!apiKey) throw new Error('Set GIPHY_API_KEY in .env or the environment first.');
    const host = createNodeHost();

    const gifs = await createGiphyProvider(host).trending({ ...DEFAULT_PREFERENCES, apiKey });

    expect(gifs.length).toBeGreaterThan(0);
    expect(gifs.length).toBeLessThanOrEqual(24);
    const [first] = gifs;
    if (!first) throw new Error('GIPHY returned no Trending GIFs.');
    const thumbnail = await host.fetchBase64(first.thumbnailUrl);
    expect(thumbnail.ok).toBe(true);
    expect(thumbnail.body.startsWith('R0lGOD')).toBe(true);
  });

  it('rejects an invalid key as invalid-key', async () => {
    const provider = createGiphyProvider(createNodeHost());

    await expect(
      provider.trending({ ...DEFAULT_PREFERENCES, apiKey: 'not-a-real-key' }),
    ).rejects.toMatchObject({ kind: 'invalid-key' });
  });
});

describe('GIPHY search (live)', () => {
  it('finds GIFs for a query in the preferred language', async () => {
    if (!apiKey) throw new Error('Set GIPHY_API_KEY in .env or the environment first.');

    const gifs = await createGiphyProvider(createNodeHost()).search('happy dance', {
      ...DEFAULT_PREFERENCES,
      apiKey,
    });

    expect(gifs.length).toBeGreaterThan(0);
    expect(gifs.length).toBeLessThanOrEqual(24);
  });

  it('accepts a query longer than 50 characters by cutting it', async () => {
    if (!apiKey) throw new Error('Set GIPHY_API_KEY in .env or the environment first.');
    const query = 'happy dance '.repeat(6);

    const search = createGiphyProvider(createNodeHost()).search(query, {
      ...DEFAULT_PREFERENCES,
      apiKey,
    });

    await expect(search).resolves.toBeInstanceOf(Array);
  });
});
