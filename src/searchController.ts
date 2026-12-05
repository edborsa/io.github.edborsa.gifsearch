/**
 * The search controller: owns what the grid shows, from the moment the view opens.
 *
 * It opens on **Trending**, searches as the user types in Asyar's search bar
 * (debounced), loads again whenever the preferences change (so a new **Rating**,
 * locale or API key applies without reopening the view), and never lets a stale
 * response overwrite a newer one.
 */
import type { Host, Unsubscribe } from './host/host';
import type { Preferences } from './preferences';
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
 * bar and the preferences, and reports every state change to `onChange`, starting
 * with `loading`. Returns a function that stops it: no further loads start after that.
 */
export function startSearch(
  host: Host,
  provider: Provider,
  onChange: (state: SearchState) => void,
): Unsubscribe {
  /** The query the grid shows or is loading ('' for Trending). */
  let current = '';
  // Counts loads; a response is shown only if no newer load started since its request.
  let latest = 0;
  let pending: ReturnType<typeof setTimeout> | undefined;

  function load(query: string, preferences: Preferences): void {
    current = query;
    const request = ++latest;
    const report = (state: SearchState) => {
      if (request === latest) onChange(state);
    };
    onChange({ status: 'loading' });
    const gifs = query ? provider.search(query, preferences) : provider.trending(preferences);
    gifs.then(
      (found) => {
        report({ status: 'results', query, gifs: found });
      },
      // A Provider rejects only with ProviderError (see the Provider interface).
      (error: unknown) => {
        report({ status: 'error', error: (error as ProviderError).kind });
      },
    );
  }

  load('', host.getPreferences());
  const stopSearch = host.onSearch((text) => {
    clearTimeout(pending);
    const query = text.trim();
    if (query === current) return;
    pending = setTimeout(() => {
      load(query, host.getPreferences());
    }, SEARCH_DEBOUNCE_MS);
  });
  // A new Rating, locale or key applies to whatever the grid shows: Trending or a search.
  const stopPreferences = host.onPreferencesChanged((preferences) => {
    load(current, preferences);
  });

  return () => {
    stopSearch();
    stopPreferences();
    clearTimeout(pending);
  };
}
