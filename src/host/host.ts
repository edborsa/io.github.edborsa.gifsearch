/**
 * The host interface: everything the extension needs from Asyar, and nothing else.
 *
 * Every module except the SDK adapters (sdkView.ts, sdkWorker.ts) depends on
 * this interface, never on the Asyar SDK. Tests replace the whole outside world
 * with `createFakeHost()` from src/testing/fakeHost.ts.
 */
import type { Preferences } from '../preferences';

/** Stops a subscription. */
export type Unsubscribe = () => void;

/** The keys the view reacts to. Escape is handled by Asyar itself (it goes back). */
export type NavigationKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Enter';

/** Options for an HTTP GET through Asyar's network service. */
export interface FetchOptions {
  /** Give up after this many milliseconds. The adapter picks a safe default. */
  readonly timeoutMs?: number;
}

/**
 * An HTTP response. Any status resolves (check `ok`); only transport failures reject.
 */
export interface HttpResponse {
  readonly status: number;
  readonly ok: boolean;
  /** The body as text, or as standard base64 for `fetchBase64`. */
  readonly body: string;
}

/** A process to run with text on its stdin. */
export interface SpawnRequest {
  /** Absolute path of a binary the manifest pre-trusts (permissionArgs). */
  readonly program: string;
  readonly args: readonly string[];
  /** Written to stdin, which is then closed. */
  readonly stdin: string;
  /** Abort the process after this many milliseconds. The adapter picks a safe default. */
  readonly timeoutMs?: number;
}

/** How a spawned process ended. */
export interface SpawnResult {
  /** The exit code, if the process reported one. */
  readonly exitCode: number | undefined;
  readonly stdout: readonly string[];
  readonly stderr: readonly string[];
}

/** Why a host call failed. */
export type HostErrorKind =
  'timeout' | 'permission' | 'network' | 'unexpected-body' | 'spawn' | 'clipboard' | 'feedback';

const HOST_ERROR_MESSAGES: Record<HostErrorKind, string> = {
  timeout: 'The request timed out.',
  permission: 'Asyar denied the permission this action needs.',
  network: 'The network request failed.',
  'unexpected-body': 'The server sent text where binary data was expected.',
  spawn: 'The helper program failed to run.',
  clipboard: 'Writing to the clipboard failed.',
  feedback: 'Showing feedback failed.',
};

/**
 * A failed host call. The message is fixed per kind and never contains
 * request details, so a URL carrying the API key can't leak through it.
 */
export class HostError extends Error {
  override readonly name = 'HostError';

  constructor(readonly kind: HostErrorKind) {
    super(HOST_ERROR_MESSAGES[kind]);
  }
}

/** Everything the extension asks of Asyar. */
export interface Host {
  /** GET a text resource (e.g. GIPHY's JSON API). Rejects with {@link HostError}. */
  fetchText(url: string, options?: FetchOptions): Promise<HttpResponse>;
  /**
   * GET a binary resource (e.g. a GIF) as standard base64. Rejects with a
   * {@link HostError}, kind `unexpected-body` if a successful response is not binary.
   */
  fetchBase64(url: string, options?: FetchOptions): Promise<HttpResponse>;
  /** Put files on the clipboard by path, as a Finder copy would. Rejects with {@link HostError}. */
  writeClipboardFiles(paths: readonly string[]): Promise<void>;
  /** Run a trusted binary in the background. Rejects with {@link HostError}. */
  spawn(request: SpawnRequest): Promise<SpawnResult>;
  /** The current preferences, read fresh on every call. */
  getPreferences(): Preferences;
  /** Called with the new preferences whenever the user changes them. */
  onPreferencesChanged(listener: (preferences: Preferences) => void): Unsubscribe;
  /** Called with the full search-bar text on every change. */
  onSearch(listener: (query: string) => void): Unsubscribe;
  /** Called for navigation keys, whether the search bar or the view has focus. */
  onKey(listener: (key: NavigationKey) => void): Unsubscribe;
  /** Show a short confirmation HUD. Asyar hides the launcher while showing it. */
  showHud(message: string): Promise<void>;
  /** Hide the launcher window. */
  hideLauncher(): void;
}
