<script lang="ts">
  import type { Gif } from './provider';
  import { whenVisible } from './thumbnailLoader';

  interface Props {
    gif: Gif;
    /** Resolves a **Thumbnail** URL to a displayable data URL. */
    loadThumbnail: (url: string) => Promise<string>;
  }

  let { gif, loadThumbnail }: Props = $props();

  /** The loaded **Thumbnail**; until then (or if it fails) the tile shows a placeholder. */
  let thumbnail = $state<string>();

  function load() {
    loadThumbnail(gif.thumbnailUrl).then(
      (dataUrl) => {
        thumbnail = dataUrl;
      },
      () => {
        // Keep the placeholder: one missing Thumbnail must not disturb the grid.
      },
    );
  }
</script>

<li class="tile" aria-label={gif.title} use:whenVisible={load}>
  {#if thumbnail}
    <img src={thumbnail} alt="" />
  {:else}
    <div class="placeholder"></div>
  {/if}
</li>

<style>
  .tile {
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-md, 6px);
    background: var(--bg-secondary, rgb(128 128 128 / 15%));
  }

  img,
  .placeholder {
    display: block;
    width: 100%;
    height: 100%;
  }

  img {
    object-fit: cover;
  }
</style>
