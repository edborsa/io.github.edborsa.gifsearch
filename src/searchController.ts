/**
 * The search controller: owns what the grid shows, from the moment the view opens.
 *
 * It loads **Trending** and loads it again whenever the preferences change,
 * so a new **Rating**, locale or API key applies without reopening the view.
 * Search-as-you-type extends it here, not in the view.
 */
import type { Host, Unsubscribe } from './host/host';
import type { Preferences } from './preferences';
import type { Gif, Provider, ProviderError, ProviderErrorKind } from './provider';

/** What the grid shows. */
export type SearchState =
  | { readonly status: 'loading' }
  | { readonly status: 'results'; readonly gifs: readonly Gif[] }
  | { readonly status: 'error'; readonly error: ProviderErrorKind };

/**
 * Starts loading **Trending** GIFs with the current preferences and reports
 * every state change to `onChange`, starting with `loading`. Returns a function
 * that stops it: no further changes are reported after that.
 */
export function startSearch(
  host: Host,
  provider: Provider,
  onChange: (state: SearchState) => void,
): Unsubscribe {
  // Counts loads; a response is shown only if no newer load started since its request.
  let latest = 0;

  function load(preferences: Preferences): void {
    const request = ++latest;
    const report = (state: SearchState) => {
      if (request === latest) onChange(state);
    };
    onChange({ status: 'loading' });
    provider.trending(preferences).then(
      (gifs) => {
        report({ status: 'results', gifs });
      },
      // A Provider rejects only with ProviderError (see the Provider interface).
      (error: unknown) => {
        report({ status: 'error', error: (error as ProviderError).kind });
      },
    );
  }

  load(host.getPreferences());
  return host.onPreferencesChanged(load);
}
