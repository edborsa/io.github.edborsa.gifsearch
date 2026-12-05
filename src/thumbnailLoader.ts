/**
 * The Thumbnail loader. Asyar's view CSP allows only `data:` images (no https:,
 * no blob:), so every **Thumbnail** is fetched through the host as base64 and
 * shown as a data URL.
 */
import type { Host } from './host/host';

/**
 * Fetches a **Thumbnail** and returns it as a `data:image/gif;base64,…` URL.
 * Rejects if the request fails or the server answers with an error status.
 */
export async function loadThumbnail(host: Host, url: string): Promise<string> {
  const response = await host.fetchBase64(url);
  if (!response.ok) throw new Error('The Thumbnail request failed.');
  return `data:image/gif;base64,${response.body}`;
}

/**
 * A Svelte action that calls `onVisible` once, the first time `node` comes into view.
 * Used to load each **Thumbnail** only when its tile is about to be seen.
 */
export function whenVisible(node: Element, onVisible: () => void): { destroy(): void } {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    onVisible();
  });
  observer.observe(node);
  return {
    destroy() {
      observer.disconnect();
    },
  };
}
