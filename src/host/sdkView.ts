/**
 * The host adapter for the view: the only view-side module that touches the Asyar SDK.
 *
 * `startView()` registers the extension with Asyar and returns a {@link Host}
 * backed by the real SDK services. Behaviour notes come from SDK 4.22 / Asyar v0.1.2.
 */
import 'asyar-sdk/tokens.css';
import {
  ClipboardItemType,
  type IClipboardHistoryService,
  type IExtensionManager,
  type IFeedbackService,
  type INetworkService,
  type IShellService,
  type ShellHandle,
} from 'asyar-sdk/contracts';
import { ExtensionContext, extensionBridge, onKey, onSearch } from 'asyar-sdk/view';
import manifest from '../../manifest.json';
import { parsePreferences } from '../preferences';
import {
  HostError,
  type FetchOptions,
  type Host,
  type HostErrorKind,
  type HttpResponse,
  type NavigationKey,
  type SpawnRequest,
  type SpawnResult,
} from './host';

/**
 * Asyar's SDK gives every IPC call 10 s before it rejects, whatever timeout
 * the network request asks for. Ask the host for less, so its own timeout fires first.
 */
export const DEFAULT_FETCH_TIMEOUT_MS = 9000;

/** A spawn that hasn't finished by then is aborted (stdin may never have been closed). */
export const DEFAULT_SPAWN_TIMEOUT_MS = 15_000;

/** The view command's component, as named in manifest.json. */
const VIEW_COMPONENT = 'GifSearchView';

const NAVIGATION_KEYS: readonly string[] = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
] satisfies NavigationKey[];

/** The parts of the SDK's view `ExtensionContext` the adapter uses. */
export interface ViewContext {
  // Mirrors the SDK signature: the caller names the service type it expects.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  getService<T>(namespace: 'network' | 'clipboard' | 'shell' | 'feedback' | 'extensions'): T;
  readonly preferences: { readonly values: Readonly<Record<string, unknown>> };
  onPreferencesChanged(listener: () => void): () => void;
  hideLauncher(): void;
}

interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

function toHostError(error: unknown, fallback: HostErrorKind): HostError {
  const code =
    typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : '';
  if (code === 'IPC_TIMEOUT') return new HostError('timeout');
  if (code === 'PERMISSION_DENIED' || code === 'PERMISSION_CONSENT_REQUIRED') {
    return new HostError('permission');
  }
  return new HostError(fallback);
}

function isBinaryContentType(contentType: string | undefined): boolean {
  return /^(image|video|audio)\/|^application\/octet-stream/i.test(contentType ?? '');
}

function asNavigationKey(event: KeyLike): NavigationKey | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return NAVIGATION_KEYS.includes(event.key) ? (event.key as NavigationKey) : undefined;
}

/** Builds a {@link Host} on top of a view `ExtensionContext`. Services are looked up per call. */
export function createSdkHost(context: ViewContext): Host {
  /** Runs an SDK call and turns any failure, sync or async, into a {@link HostError}. */
  async function guarded<T>(fallback: HostErrorKind, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      throw toHostError(error, fallback);
    }
  }

  async function get(
    url: string,
    options: FetchOptions | undefined,
    encoding: 'text' | 'base64',
  ): Promise<HttpResponse> {
    const response = await guarded('network', () =>
      context
        .getService<INetworkService>('network')
        .fetch(url, { method: 'GET', timeout: options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS }),
    );
    if (
      encoding === 'base64' &&
      response.ok &&
      !isBinaryContentType(response.headers['content-type'])
    ) {
      throw new HostError('unexpected-body');
    }
    return { status: response.status, ok: response.ok, body: response.body };
  }

  function spawn(request: SpawnRequest): Promise<SpawnResult> {
    return new Promise((resolve, reject) => {
      const stdout: string[] = [];
      const stderr: string[] = [];
      let settled = false;
      let handle: ShellHandle | undefined;
      const settle = (finish: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        finish();
      };
      const timer = setTimeout(() => {
        handle?.abort();
        settle(() => {
          reject(new HostError('timeout'));
        });
      }, request.timeoutMs ?? DEFAULT_SPAWN_TIMEOUT_MS);

      try {
        handle = context.getService<IShellService>('shell').spawn({
          program: request.program,
          args: [...request.args],
          stdin: request.stdin,
          // Without this every copy leaves a visible Run row and a "Script finished" notice.
          background: true,
        });
      } catch (error) {
        settle(() => {
          reject(toHostError(error, 'spawn'));
        });
        return;
      }
      handle.onChunk((chunk) => {
        (chunk.stream === 'stdout' ? stdout : stderr).push(chunk.data);
      });
      handle.onDone((exitCode) => {
        settle(() => {
          resolve({ exitCode, stdout, stderr });
        });
      });
      handle.onError((error) => {
        settle(() => {
          reject(toHostError(error, 'spawn'));
        });
      });
    });
  }

  return {
    fetchText: (url, options) => get(url, options, 'text'),
    fetchBase64: (url, options) => get(url, options, 'base64'),

    writeClipboardFiles: (paths) =>
      guarded('clipboard', () => {
        const now = Date.now();
        // Asyar's `files` item: `content` is a JSON array of absolute paths.
        return context.getService<IClipboardHistoryService>('clipboard').writeToClipboard({
          id: `gif-search-${String(now)}`,
          type: ClipboardItemType.Files,
          content: JSON.stringify(paths),
          createdAt: now,
          favorite: false,
        });
      }),

    spawn,

    getPreferences: () => parsePreferences(context.preferences.values),

    onPreferencesChanged: (listener) =>
      context.onPreferencesChanged(() => {
        listener(parsePreferences(context.preferences.values));
      }),

    onSearch: (listener) => onSearch(listener),

    onKey(listener) {
      const forward = (event: KeyLike) => {
        const key = asNavigationKey(event);
        if (key) listener(key);
        return key;
      };
      // Keys typed while the search bar has focus arrive from Asyar...
      const stopForwarded = onKey(forward);
      // ...but after a click inside the view they arrive as native key events.
      const onNativeKey = (event: KeyboardEvent) => {
        if (forward(event)) event.preventDefault();
      };
      window.addEventListener('keydown', onNativeKey);
      return () => {
        stopForwarded();
        window.removeEventListener('keydown', onNativeKey);
      };
    },

    showHud: (message) =>
      guarded('feedback', () => context.getService<IFeedbackService>('feedback').showHUD(message)),

    hideLauncher: () => {
      context.hideLauncher();
    },
  };
}

/**
 * Registers the view half of the extension with Asyar and returns the real {@link Host}.
 * Call once, from the view entry point.
 */
export function startView(): Host {
  const context = new ExtensionContext();
  context.setExtensionId(manifest.id);
  extensionBridge.registerManifest(manifest);
  extensionBridge.registerExtensionImplementation(manifest.id, {
    executeCommand(commandId: string) {
      if (commandId !== 'search') return Promise.resolve(undefined);
      const viewPath = `${manifest.id}/${VIEW_COMPONENT}`;
      context.getService<IExtensionManager>('extensions').navigateToView(viewPath);
      return Promise.resolve({ type: 'view', viewPath });
    },
  });
  return createSdkHost(context);
}
