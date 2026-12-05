/**
 * Every **Provider** the extension offers, by the id the provider preference uses.
 */
import { createGiphyProvider } from './giphy';
import type { Host } from './host/host';
import { createKlipyProvider } from './klipy';
import type { ProviderId } from './preferences';
import type { Provider } from './provider';

/** Builds one {@link Provider} per id, all reaching the network only through `host`. */
export function createProviders(host: Host): Readonly<Record<ProviderId, Provider>> {
  return { giphy: createGiphyProvider(host), klipy: createKlipyProvider(host) };
}
