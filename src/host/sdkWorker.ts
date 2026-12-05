/**
 * The host adapter for the worker: the only worker-side module that touches the Asyar SDK.
 *
 * The manifest's root `searchable: true` makes Asyar forward search-bar text to
 * the view, and Asyar requires a background worker for that. The worker itself
 * contributes nothing to Asyar's root search.
 */
import { ExtensionContext, extensionBridge } from 'asyar-sdk/worker';
import manifest from '../../manifest.json';

/** Registers the worker half of the extension with Asyar. Call once, from the worker entry point. */
export function startWorker(): void {
  const context = new ExtensionContext();
  context.setExtensionId(manifest.id);
  extensionBridge.registerManifest(manifest);
  extensionBridge.registerExtensionImplementation(manifest.id, {
    // Root-search queries reach this on every keystroke, so it stays trivial and offline.
    search: () => Promise.resolve([]),
    executeCommand: () => Promise.resolve(undefined),
  });
}
