<script lang="ts">
  import type { Host } from './host/host';

  interface Props {
    /** Everything the view needs from Asyar. Wired up by later tickets. */
    host: Host;
  }

  let { host: _host }: Props = $props();
</script>

<div class="gif-search">
  <main class="results" aria-label="GIFs"></main>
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

  .attribution {
    padding: var(--space-2, 8px) var(--space-4, 16px);
    border-top: 1px solid var(--separator, rgb(128 128 128 / 25%));
    font-size: var(--font-size-xs, 11px);
    color: var(--text-secondary, inherit);
    text-align: right;
  }
</style>
