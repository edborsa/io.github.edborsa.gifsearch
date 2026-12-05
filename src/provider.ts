/**
 * The domain shape every **Provider** returns, independent of GIPHY or KLIPY.
 * The UI and the search controller depend on this module, never on a Provider's API.
 */
import type { Preferences } from './preferences';

/** One **GIF**, reduced to what the extension shows and copies. */
export interface Gif {
  /** The Provider's id for the GIF. Not yet validated as a file name. */
  readonly id: string;
  /** A human-readable title, never empty. */
  readonly title: string;
  /** The small animated **Rendition** shown in the grid. */
  readonly thumbnailUrl: string;
  /** The **Original** `.gif` **Rendition**, the one that gets copied. */
  readonly originalUrl: string;
  /** The **Original**'s size in bytes, if the Provider reported it. */
  readonly originalSize: number | undefined;
}

/** Why a Provider call failed. */
export type ProviderErrorKind =
  /** The user hasn't set this Provider's API key, so nothing was requested. */
  'missing-key' | 'invalid-key' | 'rate-limited' | 'offline' | 'provider';

const PROVIDER_ERROR_MESSAGES: Record<ProviderErrorKind, string> = {
  'missing-key': 'The Provider has no API key.',
  'invalid-key': 'The Provider rejected the API key.',
  'rate-limited': 'The Provider is rate-limiting requests.',
  offline: 'The Provider could not be reached.',
  provider: 'The Provider sent an unexpected response.',
};

/**
 * A failed Provider call. The message is fixed per kind, so neither the API key
 * nor a request URL carrying it can leak through it.
 */
export class ProviderError extends Error {
  override readonly name = 'ProviderError';

  constructor(readonly kind: ProviderErrorKind) {
    super(PROVIDER_ERROR_MESSAGES[kind]);
  }
}

/** What the view shows to credit a Provider, as its terms require. */
export interface Attribution {
  /** The footer text, such as "Powered by GIPHY". */
  readonly footer: string;
  /** A heading above the grid, for a Provider that requires one; undefined otherwise. */
  readonly heading: string | undefined;
}

/** The service that hosts **GIFs** and answers searches. Every method rejects only with {@link ProviderError}. */
export interface Provider {
  /** The Provider's display name, used in messages (e.g. "GIPHY"). */
  readonly name: string;
  readonly attribution: Attribution;
  /** The Provider's current **Trending** GIFs, filtered by the preferred **Rating**. */
  trending(preferences: Preferences): Promise<readonly Gif[]>;
  /**
   * The GIFs matching `query`, filtered by the preferred **Rating** and read in the
   * preferred locale. The Provider trims the query and cuts it to what its API accepts.
   */
  search(query: string, preferences: Preferences): Promise<readonly Gif[]>;
}
