/**
 * Helpers every **Provider** module shares. Nothing here knows any Provider's API.
 */
import type { Host, HttpResponse } from './host/host';
import { ProviderError, type Gif } from './provider';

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
