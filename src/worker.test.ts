import type { Extension } from 'asyar-sdk/contracts';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import manifest from '../manifest.json';
import { ExtensionContext, extensionBridge } from './testing/fakeSdk';

vi.mock('asyar-sdk/worker', () => import('./testing/fakeSdk'));

describe('the worker entry point', () => {
  beforeAll(async () => {
    await import('./worker');
  });

  it('registers the extension with Asyar under its manifest id', () => {
    expect(ExtensionContext.created.map((context) => context.extensionId)).toEqual([manifest.id]);
    expect(extensionBridge.manifests).toEqual([manifest]);
    expect(extensionBridge.implementations.map((entry) => entry.id)).toEqual([manifest.id]);
  });

  it("adds nothing to Asyar's root search, so the search bar only feeds the view", async () => {
    const worker = extensionBridge.implementations[0]?.implementation as Extension;

    await expect(worker.search?.('cats')).resolves.toEqual([]);
    await expect(worker.executeCommand('search')).resolves.toBeUndefined();
  });
});
