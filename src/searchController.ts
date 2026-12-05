/**
 * The search controller: owns what the grid shows, from the moment the view opens.
 *
 * It opens on **Trending**, searches as the user types in Asyar's search bar
 * (debounced), and never lets a stale response overwrite a newer one.
 */
import type { Host, Unsubscribe } from './host/host';
import type { Gif, Provider, ProviderError, ProviderErrorKind } from './provider';

/** How long the search bar must stay unchanged before a search starts. */
export const SEARCH_DEBOUNCE_MS = 300;

/** What the grid shows. */
export type SearchState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'results';
      /** What the GIFs match: the trimmed search text, or '' for **Trending**. */
      readonly query: string;
      readonly gifs: readonly Gif[];
    }
  | { readonly status: 'error'; readonly error: ProviderErrorKind };

/**
 * Loads **Trending** GIFs with the current preferences, then follows the search
 * bar, and reports every state change to `onChange`, starting with `loading`.
 * Returns a function that stops following the search bar and drops a pending search.
 */
export function startSearch(
  host: Host,
  provider: Provider,
  onChange: (state: SearchState) => void,
): Unsubscribe {
  /** The query the grid shows or is loading. */
  let current = '';
  /** Counts requests; only the latest one may report. */
  let generation = 0;
  let pending: ReturnType<typeof setTimeout> | undefined;

  function run(query: string): void {
    current = query;
    const request = ++generation;
    onChange({ status: 'loading' });
    const preferences = host.getPreferences();
    const gifs = query ? provider.search(query, preferences) : provider.trending(preferences);
    gifs.then(
      (found) => {
        if (request === generation) onChange({ status: 'results', query, gifs: found });
      },
      // A Provider rejects only with ProviderError (see the Provider interface).
      (error: unknown) => {
        if (request === generation)
          onChange({ status: 'error', error: (error as ProviderError).kind });
      },
    );
  }

  run('');
  const stopListening = host.onSearch((text) => {
    clearTimeout(pending);
    const query = text.trim();
    if (query === current) return;
    pending = setTimeout(() => {
      run(query);
    }, SEARCH_DEBOUNCE_MS);
  });

  return () => {
    stopListening();
    clearTimeout(pending);
  };
}
