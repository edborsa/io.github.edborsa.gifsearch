<script lang="ts">
  import { onMount } from 'svelte';
  import GifTile from './GifTile.svelte';
  import { createGiphyProvider } from './giphy';
  import type { Host } from './host/host';
  import type { ProviderErrorKind } from './provider';
  import { startSearch, type SearchState } from './searchController';
  import { loadThumbnail } from './thumbnailLoader';

  // Fixed texts only: nothing from a request (which carries the API key) is ever shown.
  const ERROR_MESSAGES: Record<ProviderErrorKind, string> = {
    'invalid-key': "GIPHY rejected your API key. Fix it in GIF Search's extension preferences.",
    'rate-limited': 'GIPHY is limiting requests right now. Try again later.',
    offline: "Couldn't reach GIPHY. You may be offline, or the request failed or timed out.",
    provider: "Couldn't load GIFs from GIPHY. Something went wrong on GIPHY's side.",
  };

  interface Props {
    /** Everything the view needs from Asyar. */
    host: Host;
  }

  let { host }: Props = $props();

  let search = $state<SearchState>({ status: 'loading' });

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
      <ul class="grid" aria-label={search.query ? `GIFs for “${search.query}”` : 'Trending GIFs'}>
        {#each search.gifs as gif (gif.id)}
          <GifTile {gif} loadThumbnail={(url: string) => loadThumbnail(host, url)} />
        {/each}
      </ul>
    {:else if search.status === 'error'}
      <p class="message" role="alert">{ERROR_MESSAGES[search.error]}</p>
    {/if}
  </main>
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
    grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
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

  .attribution {
    padding: var(--space-2, 8px) var(--space-4, 16px);
    border-top: 1px solid var(--separator, rgb(128 128 128 / 25%));
    font-size: var(--font-size-xs, 11px);
    color: var(--text-secondary, inherit);
    text-align: right;
  }
</style>
