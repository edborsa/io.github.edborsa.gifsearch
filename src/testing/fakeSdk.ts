/**
 * A stand-in for the `asyar-sdk/view` and `asyar-sdk/worker` modules, for tests only:
 *
 *   vi.mock('asyar-sdk/view', () => import('./testing/fakeSdk'));
 *   vi.mock('asyar-sdk/worker', () => import('./testing/fakeSdk'));
 *
 * It mirrors the parts of the SDK the adapters use and records what the code
 * under test registers, so tests can assert it and drive host events.
 */

/** Mirrors `ViewKeyEvent` from `asyar-sdk/view`. */
export interface ViewKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const searchListeners = new Set<(query: string) => void>();
const keyListeners = new Set<(event: ViewKeyEvent) => void>();

/** Mirrors `onSearch` from `asyar-sdk/view`: subscribes to search-bar text. Returns an unsubscribe. */
export function onSearch(listener: (query: string) => void): () => void {
  searchListeners.add(listener);
  return () => {
    searchListeners.delete(listener);
  };
}

/** Mirrors `onKey` from `asyar-sdk/view`: subscribes to navigation keys. Returns an unsubscribe. */
export function onKey(listener: (event: ViewKeyEvent) => void): () => void {
  keyListeners.add(listener);
  return () => {
    keyListeners.delete(listener);
  };
}

/** Records registrations instead of talking to Asyar. */
export const extensionBridge = {
  manifests: [] as unknown[],
  implementations: [] as { id: string; implementation: unknown }[],
  registerManifest(manifest: unknown): void {
    this.manifests.push(manifest);
  },
  registerExtensionImplementation(id: string, implementation: unknown): void {
    this.implementations.push({ id, implementation });
  },
};

/** A fake view `ExtensionContext`. Tests put fake services in `services`. */
export class ExtensionContext {
  static readonly created: ExtensionContext[] = [];

  extensionId = '';
  readonly services = new Map<string, unknown>();
  preferences: { values: Readonly<Record<string, unknown>> } = { values: { commands: {} } };
  launcherHides = 0;
  private readonly preferenceListeners = new Set<() => void>();

  constructor() {
    ExtensionContext.created.push(this);
  }

  setExtensionId(id: string): void {
    this.extensionId = id;
  }

  // Mirrors the SDK signature: the caller names the service type it expects.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  getService<T>(namespace: string): T {
    return this.services.get(namespace) as T;
  }

  onPreferencesChanged(listener: () => void): () => void {
    this.preferenceListeners.add(listener);
    return () => {
      this.preferenceListeners.delete(listener);
    };
  }

  hideLauncher(): void {
    this.launcherHides += 1;
  }

  /** Test control: Asyar pushes new preference values, as after an edit in Settings. */
  pushPreferences(values: Readonly<Record<string, unknown>>): void {
    this.preferences = { values: { ...values, commands: {} } };
    this.preferenceListeners.forEach((listener) => {
      listener();
    });
  }
}

/** Test controls for the module-level parts of the fake. */
export const fakeSdk = {
  /** Asyar forwards the search-bar text (`asyar:view:search`). */
  emitSearch(query: string): void {
    searchListeners.forEach((listener) => {
      listener(query);
    });
  },
  /** Asyar forwards a key pressed in the search bar (`asyar:view:keydown`). */
  emitKey(key: string, modifiers: Partial<Omit<ViewKeyEvent, 'key'>> = {}): void {
    const event = { key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
    keyListeners.forEach((listener) => {
      listener({ ...event, ...modifiers });
    });
  },
  /** Forgets every registration and subscriber. */
  reset(): void {
    searchListeners.clear();
    keyListeners.clear();
    extensionBridge.manifests.length = 0;
    extensionBridge.implementations.length = 0;
    ExtensionContext.created.length = 0;
  },
};
