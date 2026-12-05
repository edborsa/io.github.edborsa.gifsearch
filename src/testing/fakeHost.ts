/**
 * A fake {@link Host} for tests: the whole outside world at one seam.
 *
 * It serves canned responses through handlers, records every clipboard write,
 * spawn, fetch, HUD and launcher hide, and lets a test type into the search bar,
 * press keys and change preferences as the user would.
 */
import type {
  FetchOptions,
  Host,
  HttpResponse,
  NavigationKey,
  SpawnRequest,
  SpawnResult,
  Unsubscribe,
} from '../host/host';
import { DEFAULT_PREFERENCES, type Preferences } from '../preferences';

/** One recorded fetch. */
export interface FakeFetch {
  readonly url: string;
  readonly encoding: 'text' | 'base64';
  readonly timeoutMs: number | undefined;
}

type MaybePromise<T> = T | Promise<T>;

/** How the fake answers. Every handler may return a value or a promise (to control timing). */
export interface FakeHostOptions {
  readonly preferences?: Partial<Preferences>;
  /** Answers fetches. Without it every fetch rejects, so missing fixtures fail loudly. */
  readonly fetch?: (request: FakeFetch) => MaybePromise<HttpResponse>;
  /** Answers spawns. Defaults to exit code 0 with no output. */
  readonly spawn?: (request: SpawnRequest) => MaybePromise<SpawnResult>;
  /** Answers clipboard writes. Defaults to success. */
  readonly writeClipboardFiles?: (paths: readonly string[]) => MaybePromise<void>;
  /** Answers HUDs. Defaults to success, which also hides the launcher (as Asyar does). */
  readonly showHud?: (message: string) => MaybePromise<void>;
}

/** A {@link Host} plus the controls and records a test needs. */
export interface FakeHost extends Host {
  readonly fetches: FakeFetch[];
  readonly spawns: SpawnRequest[];
  readonly clipboardWrites: (readonly string[])[];
  readonly huds: string[];
  /** Launcher hides: `hideLauncher()` calls plus HUDs shown (Asyar hides the launcher for a HUD). */
  readonly launcherHides: number;
  /** Simulates the user editing the search bar. */
  typeQuery(query: string): void;
  /** Simulates the user pressing a navigation key. */
  pressKey(key: NavigationKey): void;
  /** Simulates the user editing preferences in Asyar's settings. */
  changePreferences(changes: Partial<Preferences>): void;
}

function subscribe<T>(
  listeners: Set<(value: T) => void>,
  listener: (value: T) => void,
): Unsubscribe {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Builds a fresh {@link FakeHost}. */
export function createFakeHost(options: FakeHostOptions = {}): FakeHost {
  let preferences: Preferences = { ...DEFAULT_PREFERENCES, ...options.preferences };
  const searchListeners = new Set<(query: string) => void>();
  const keyListeners = new Set<(key: NavigationKey) => void>();
  const preferenceListeners = new Set<(preferences: Preferences) => void>();
  const fetchHandler =
    options.fetch ??
    ((request: FakeFetch) => {
      throw new Error(`fake host: no fetch handler for ${request.url}`);
    });
  const spawnHandler = options.spawn ?? (() => ({ exitCode: 0, stdout: [], stderr: [] }));
  const clipboardHandler = options.writeClipboardFiles ?? (() => undefined);
  const hudHandler = options.showHud ?? (() => undefined);

  const host = {
    fetches: [] as FakeFetch[],
    spawns: [] as SpawnRequest[],
    clipboardWrites: [] as (readonly string[])[],
    huds: [] as string[],
    launcherHides: 0,

    async fetchText(url: string, fetchOptions?: FetchOptions) {
      const request: FakeFetch = { url, encoding: 'text', timeoutMs: fetchOptions?.timeoutMs };
      host.fetches.push(request);
      return fetchHandler(request);
    },
    async fetchBase64(url: string, fetchOptions?: FetchOptions) {
      const request: FakeFetch = { url, encoding: 'base64', timeoutMs: fetchOptions?.timeoutMs };
      host.fetches.push(request);
      return fetchHandler(request);
    },
    async writeClipboardFiles(paths: readonly string[]) {
      host.clipboardWrites.push(paths);
      await clipboardHandler(paths);
    },
    async spawn(request: SpawnRequest) {
      host.spawns.push(request);
      return spawnHandler(request);
    },
    getPreferences: () => preferences,
    onPreferencesChanged: (listener: (preferences: Preferences) => void) =>
      subscribe(preferenceListeners, listener),
    onSearch: (listener: (query: string) => void) => subscribe(searchListeners, listener),
    onKey: (listener: (key: NavigationKey) => void) => subscribe(keyListeners, listener),
    async showHud(message: string) {
      host.huds.push(message);
      await hudHandler(message);
      // Asyar hides the launcher while it shows a HUD.
      host.launcherHides += 1;
    },
    hideLauncher() {
      host.launcherHides += 1;
    },

    typeQuery(query: string) {
      searchListeners.forEach((listener) => {
        listener(query);
      });
    },
    pressKey(key: NavigationKey) {
      keyListeners.forEach((listener) => {
        listener(key);
      });
    },
    changePreferences(changes: Partial<Preferences>) {
      preferences = { ...preferences, ...changes };
      preferenceListeners.forEach((listener) => {
        listener(preferences);
      });
    },
  };
  return host;
}
