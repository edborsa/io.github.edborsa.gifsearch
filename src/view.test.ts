import { mount } from 'svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import manifest from '../manifest.json';
import GifSearchView from './GifSearchView.svelte';
import type { Host } from './host/host';
import { ExtensionContext, extensionBridge } from './testing/fakeSdk';

vi.mock('asyar-sdk/view', () => import('./testing/fakeSdk'));
vi.mock('svelte', async (importOriginal) => {
  const svelte = await importOriginal<typeof import('svelte')>();
  return { ...svelte, mount: vi.fn(svelte.mount) };
});

// The entry point runs once per module registry; vi.resetModules() would load a
// second copy of Svelte's runtime, so the missing-#app case lives in its own file.
describe('the view entry point', () => {
  let mountCalls: Parameters<typeof mount>[] = [];

  beforeAll(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    await import('./view');
    // restoreMocks clears call records before each test, so keep them now.
    mountCalls = [...vi.mocked(mount).mock.calls];
  });

  it('registers the extension with Asyar under its manifest id', () => {
    expect(ExtensionContext.created.map((context) => context.extensionId)).toEqual([manifest.id]);
    expect(extensionBridge.manifests).toEqual([manifest]);
    expect(extensionBridge.implementations.map((entry) => entry.id)).toEqual([manifest.id]);
  });

  it('mounts the GIF Search view into #app', () => {
    expect(document.querySelector('#app')?.textContent).toContain('Powered by GIPHY');
  });

  it('gives the view the real host adapter, wired to the registered context', () => {
    expect(mountCalls).toHaveLength(1);
    const [component, options] = mountCalls[0] ?? [];
    const host = (options?.props as { host: Host } | undefined)?.host;
    host?.hideLauncher();

    expect(component).toBe(GifSearchView);
    expect(options?.target).toBe(document.querySelector('#app'));
    expect(ExtensionContext.created[0]?.launcherHides).toBe(1);
  });
});
