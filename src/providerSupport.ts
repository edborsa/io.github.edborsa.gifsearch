/**
 * Helpers every **Provider** module shares. Nothing here knows any Provider's API.
 */
import type { Host, HttpResponse } from './host/host';
import { ProviderError, type Gif, type ProviderErrorKind } from './provider';

/**
 * How many GIFs one request asks for: KLIPY's default page size, and within the
 * 50 that GIPHY beta keys allow. The grid shows them as 4 rows of 6.
 */
export const PAGE_SIZE = 24;

/** The title of a GIF its Provider sent without one. */
const UNTITLED = 'Untitled GIF';

/** The Provider's title for a GIF, or a fixed one if it sent none, so a title is never empty. */
export function gifTitle(value: unknown): string {
  return text(value) || UNTITLED;
}

/** The user's key for a Provider, or a `missing-key` {@link ProviderError} before any request is made. */
export function requireKey(key: string): string {
  if (!key) throw new ProviderError('missing-key');
  return key;
}

/**
 * The error kind for a Provider API's failed HTTP status: 401 or 403 means the key
 * was rejected, 429 that requests are rate-limited, anything else a Provider failure.
 */
export function errorKindForStatus(status: number): ProviderErrorKind {
  if (status === 401 || status === 403) return 'invalid-key';
  if (status === 429) return 'rate-limited';
  return 'provider';
}

/** Reads `value[key]`, or undefined if `value` isn't an object. */
export function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

/** `value` if it is a string, otherwise undefined. */
export function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * GETs a Provider API URL. Any status resolves; a transport failure or timeout
 * rejects with an `offline` {@link ProviderError}.
 */
export async function getText(host: Host, url: string): Promise<HttpResponse> {
  try {
    return await host.fetchText(url);
  } catch {
    // The original error is dropped on purpose: it may quote the URL, which holds the key.
    throw new ProviderError('offline');
  }
}

/** Drops GIFs that failed to map and repeats of an id: the grid needs every id once. */
export function uniqueGifs(gifs: readonly (Gif | undefined)[]): Gif[] {
  const byId = new Map<string, Gif>();
  for (const gif of gifs) {
    if (gif && !byId.has(gif.id)) byId.set(gif.id, gif);
  }
  return [...byId.values()];
}
