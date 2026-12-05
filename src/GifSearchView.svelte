<script lang="ts">
  import { onMount } from 'svelte';
  import GifTile from './GifTile.svelte';
  import { copyGif, type CopyFailure } from './gifCopier';
  import { navigate } from './gridNavigation';
  import type { Host, NavigationKey } from './host/host';
  import type { Gif, ProviderErrorKind } from './provider';
  import { createProviders } from './providers';
  import { startSearch, type SearchState } from './searchController';
  import { loadThumbnail } from './thumbnailLoader';

  /**
   * Tiles per row. The grid's CSS uses this same number, so arrow keys move
   * through exactly the rows the user sees. 24 GIFs make 4 complete rows.
   */
  const COLUMNS = 6;

  // Fixed texts plus the Provider's name only: nothing from a request (which
  // carries the API key) is ever shown.
  type Message = (provider: string) => string;

  const ERROR_MESSAGES: Record<ProviderErrorKind, Message> = {
    'missing-key': (p) => `Add your ${p} API key in GIF Search's extension preferences.`,
    'invalid-key': (p) =>
      `${p} rejected your API key. Fix it in GIF Search's extension preferences.`,
    'rate-limited': (p) => `${p} is limiting requests right now. Try again later.`,
    offline: (p) => `Couldn't reach ${p}. You may be offline, or the request failed or timed out.`,
    provider: (p) => `Couldn't load GIFs from ${p}. Something went wrong on ${p}'s side.`,
  };

  const COPY_FAILURE_MESSAGES: Record<CopyFailure, Message> = {
    'unsafe-id': (p) => `This GIF can't be copied: ${p} sent an id that isn't a safe file name.`,
    'too-large': () => 'This GIF is too large to copy (over 10 MiB). Pick another one.',
    download: () =>
      "Couldn't download the GIF. You may be offline, or the download failed or timed out.",
    'download-unknown-size': () =>
      "Couldn't download the GIF. It may be over Asyar's 10 MiB limit, or you may be offline, or the download failed or timed out.",
    'not-a-gif': (p) => `${p} didn't send a GIF file, so nothing was copied.`,
    write: () => "Couldn't save the GIF to a temporary file, so nothing was copied.",
    clipboard: () => "Couldn't put the GIF on the clipboard.",
  };

  interface Props {
    /** Everything the view needs from Asyar. */
    host: Host;
  }

  let { host }: Props = $props();

  /** What the grid shows. Undefined only until the controller starts, on mount. */
  let search = $state<SearchState>();

  /** The credit the active Provider's terms require. */
  const attribution = $derived(search?.provider.attribution);

  /** The GIFs in the grid, in display order. */
  const gifs = $derived(search?.status === 'loaded' ? search.gifs : []);

  /** Index of the selected GIF, or -1 when the grid is empty. Resets to the first GIF when the GIFs change. */
  let selectedIndex = $derived(gifs.length > 0 ? 0 : -1);

  /** The selected GIF: the one Enter copies. */
  const selectedGif = $derived<Gif | undefined>(gifs[selectedIndex]);

  /** Whether a copy is running. Enter and clicks are ignored until it ends. */
  let copying = $state(false);

  /** Why the last copy failed, and the Provider of that GIF, until the next copy starts. */
  let copyFailure = $state<{ readonly failure: CopyFailure; readonly provider: string }>();

  async function copy(gif: Gif): Promise<void> {
    // The GIF is in the grid, so the search state (and its Provider) are known.
    const provider = (search as SearchState).provider.name;
    copying = true;
    copyFailure = undefined;
    const result = await copyGif(host, gif);
    copying = false;
    if (!result.ok) copyFailure = { failure: result.failure, provider };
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
    startSearch(host, createProviders(host), (next) => {
      search = next;
    }),
  );
</script>

<div class="gif-search">
  {#if attribution?.heading}
    <h1 class="heading">{attribution.heading}</h1>
  {/if}
  <main class="gifs" aria-label="GIFs">
    {#if search?.status === 'loaded' && search.gifs.length === 0}
      <p class="message" role="status">No GIFs found</p>
    {:else if search?.status === 'loaded'}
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
    {:else if search?.status === 'error'}
      <p class="message" role="alert">{ERROR_MESSAGES[search.error](search.provider.name)}</p>
    {/if}
  </main>
  {#if copying}
    <p class="copy-status" role="status">Copying…</p>
  {:else if copyFailure}
    <p class="copy-status" role="alert">
      {COPY_FAILURE_MESSAGES[copyFailure.failure](copyFailure.provider)}
    </p>
  {/if}
  {#if attribution}
    <footer class="attribution">{attribution.footer}</footer>
  {/if}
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

  .heading {
    margin: 0;
    padding: var(--space-2, 8px) var(--space-4, 16px);
    border-bottom: 1px solid var(--separator, rgb(128 128 128 / 25%));
    font-size: var(--font-size-sm, 12px);
    font-weight: 600;
    color: var(--text-secondary, inherit);
  }

  .gifs {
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
