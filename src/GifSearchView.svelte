<script lang="ts">
  import { onMount } from 'svelte';
  import GifTile from './GifTile.svelte';
  import { copyGif, type CopyFailure } from './gifCopier';
  import { createGiphyProvider } from './giphy';
  import { navigate } from './gridNavigation';
  import type { Host, NavigationKey } from './host/host';
  import type { Gif, ProviderErrorKind } from './provider';
  import { startSearch, type SearchState } from './searchController';
  import { loadThumbnail } from './thumbnailLoader';

  /**
   * Tiles per row. The grid's CSS uses this same number, so arrow keys move
   * through exactly the rows the user sees. 24 results make 4 full rows.
   */
  const COLUMNS = 6;

  // Fixed texts only: nothing from a request (which carries the API key) is ever shown.
  const ERROR_MESSAGES: Record<ProviderErrorKind, string> = {
    'invalid-key': "GIPHY rejected your API key. Fix it in GIF Search's extension preferences.",
    'rate-limited': 'GIPHY is limiting requests right now. Try again later.',
    offline: "Couldn't reach GIPHY. You may be offline, or the request failed or timed out.",
    provider: "Couldn't load GIFs from GIPHY. Something went wrong on GIPHY's side.",
  };

  const COPY_FAILURE_MESSAGES: Record<CopyFailure, string> = {
    'unsafe-id': "This GIF can't be copied: GIPHY sent an id that isn't a safe file name.",
    'too-large': 'This GIF is too large to copy (over 10 MiB). Pick another one.',
    download: "Couldn't download the GIF. You may be offline, or the download failed or timed out.",
    'not-a-gif': "GIPHY didn't send a GIF file, so nothing was copied.",
    write: "Couldn't save the GIF to a temporary file, so nothing was copied.",
    clipboard: "Couldn't put the GIF on the clipboard.",
  };

  interface Props {
    /** Everything the view needs from Asyar. */
    host: Host;
  }

  let { host }: Props = $props();

  let search = $state<SearchState>({ status: 'loading' });

  /** The GIFs in the grid, in display order. */
  const gifs = $derived(search.status === 'results' ? search.gifs : []);

  /** Index of the selected GIF, or -1 when the grid is empty. Resets to the first GIF when the results change. */
  let selectedIndex = $derived(gifs.length > 0 ? 0 : -1);

  /** The selected GIF: the one Enter copies. */
  const selectedGif = $derived<Gif | undefined>(gifs[selectedIndex]);

  /** Whether a copy is running. Enter and clicks are ignored until it ends. */
  let copying = $state(false);

  /** Why the last copy failed, until the next one starts. */
  let copyFailure = $state<CopyFailure>();

  async function copy(gif: Gif): Promise<void> {
    copying = true;
    copyFailure = undefined;
    const result = await copyGif(host, gif);
    copying = false;
    if (!result.ok) copyFailure = result.failure;
  }

  function onKey(key: NavigationKey) {
    if (key === 'Enter') {
      if (selectedGif && !copying) void copy(selectedGif);
      return;
    }
    selectedIndex = navigate(selectedIndex, key, COLUMNS, gifs.length);
  }

  $effect(() => host.onKey(onKey));

  onMount(() =>
    startSearch(host, createGiphyProvider(host), (next) => {
      search = next;
    }),
  );
</script>

<div class="gif-search">
  <main class="results" aria-label="GIFs">
    {#if search.status === 'results' && search.gifs.length === 0}
      <p class="message" role="status">No GIFs found</p>
    {:else if search.status === 'results'}
      <ul
        class="grid"
        aria-label={search.query ? `GIFs for “${search.query}”` : 'Trending GIFs'}
        style:--columns={COLUMNS}
      >
        {#each gifs as gif, index (gif.id)}
          <GifTile
            {gif}
            selected={gif === selectedGif}
            onClick={() => {
              if (copying) return;
              selectedIndex = index;
              void copy(gif);
            }}
            loadThumbnail={(url: string) => loadThumbnail(host, url)}
          />
        {/each}
      </ul>
    {:else if search.status === 'error'}
      <p class="message" role="alert">{ERROR_MESSAGES[search.error]}</p>
    {/if}
  </main>
  {#if copying}
    <p class="copy-status" role="status">Copying…</p>
  {:else if copyFailure}
    <p class="copy-status" role="alert">{COPY_FAILURE_MESSAGES[copyFailure]}</p>
  {/if}
  <footer class="attribution">Powered by GIPHY</footer>
</div>

<style>
  .gif-search {
    display: flex;
    flex-direction: column;
    height: 100vh;
    font-family: var(--font-ui, system-ui, sans-serif);
    color: var(--text-primary, inherit);
    background: var(--bg-primary, transparent);
  }

  .results {
    flex: 1;
    overflow-y: auto;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    gap: var(--space-2, 8px);
    margin: 0;
    padding: var(--space-3, 12px);
    list-style: none;
  }

  .message {
    margin: 0;
    padding: var(--space-6, 24px) var(--space-4, 16px);
    color: var(--text-secondary, inherit);
    text-align: center;
  }

  .copy-status {
    margin: 0;
    padding: var(--space-2, 8px) var(--space-4, 16px);
    border-top: 1px solid var(--separator, rgb(128 128 128 / 25%));
    font-size: var(--font-size-sm, 12px);
    color: var(--text-secondary, inherit);
  }

  .attribution {
    padding: var(--space-2, 8px) var(--space-4, 16px);
    border-top: 1px solid var(--separator, rgb(128 128 128 / 25%));
    font-size: var(--font-size-xs, 11px);
    color: var(--text-secondary, inherit);
    text-align: right;
  }
</style>
