/**
 * A {@link Host} for the live test: real HTTP through Node's fetch, nothing else.
 * Errors carry only a fixed message, never the URL (which holds the API key).
 */
import { HostError, type Host, type HttpResponse } from '../src/host/host';

const TIMEOUT_MS = 9000;

async function get(url: string, encoding: 'text' | 'base64'): Promise<HttpResponse> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new HostError('network');
  }
  const body =
    encoding === 'text'
      ? await response.text()
      : Buffer.from(await response.arrayBuffer()).toString('base64');
  return { status: response.status, ok: response.ok, body };
}

function unsupported(): never {
  throw new Error('The live test host only fetches.');
}

/** Builds a host whose fetches go to the real network. */
export function createNodeHost(): Host {
  return {
    fetchText: (url) => get(url, 'text'),
    fetchBase64: (url) => get(url, 'base64'),
    writeClipboardFiles: unsupported,
    spawn: unsupported,
    getPreferences: unsupported,
    onPreferencesChanged: unsupported,
    onSearch: unsupported,
    onKey: unsupported,
    showHud: unsupported,
    hideLauncher: unsupported,
  };
}
