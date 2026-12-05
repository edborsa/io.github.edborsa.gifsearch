/**
 * The search controller: owns what the grid shows, from the moment the view opens.
 *
 * Today it loads **Trending** once. Search-as-you-type, stale-response handling
 * and refetching on preference changes extend it here, not in the view.
 */
import type { Host } from './host/host';
import type { Gif, Provider, ProviderError, ProviderErrorKind } from './provider';

/** What the grid shows. */
export type SearchState =
  | { readonly status: 'loading' }
  | { readonly status: 'results'; readonly gifs: readonly Gif[] }
  | { readonly status: 'error'; readonly error: ProviderErrorKind };

/**
 * Starts loading **Trending** GIFs with the current preferences and reports
 * every state change to `onChange`, starting with `loading`.
 */
export function startSearch(
  host: Host,
  provider: Provider,
  onChange: (state: SearchState) => void,
): void {
  onChange({ status: 'loading' });
  provider.trending(host.getPreferences()).then(
    (gifs) => {
      onChange({ status: 'results', gifs });
    },
    // A Provider rejects only with ProviderError (see the Provider interface).
    (error: unknown) => {
      onChange({ status: 'error', error: (error as ProviderError).kind });
    },
  );
}
