<script lang="ts">
  import type { Gif } from './provider';
  import { whenVisible } from './thumbnailLoader';

  interface Props {
    gif: Gif;
    /** Whether this is the selected GIF: it is highlighted and kept scrolled into view. */
    selected: boolean;
    /** Called when the user clicks the tile (the view selects and copies it). */
    onClick: () => void;
    /** Resolves a **Thumbnail** URL to a displayable data URL. */
    loadThumbnail: (url: string) => Promise<string>;
  }

  let { gif, selected, onClick, loadThumbnail }: Props = $props();

  let tile: HTMLLIElement;

  $effect(() => {
    if (selected) tile.scrollIntoView({ block: 'nearest' });
  });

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

<li
  bind:this={tile}
  class="tile"
  class:selected
  aria-label={gif.title}
  aria-current={selected ? 'true' : undefined}
  use:whenVisible={load}
>
  <button type="button" aria-label={gif.title} onclick={onClick}>
    {#if thumbnail}
      <img src={thumbnail} alt="" />
    {:else}
      <div class="placeholder"></div>
    {/if}
  </button>
</li>

<style>
  .tile {
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-md, 6px);
    background: var(--bg-secondary, rgb(128 128 128 / 15%));
  }

  .tile.selected {
    outline: 2px solid var(--accent-primary, #0a84ff);
    outline-offset: 2px;
  }

  button {
    display: block;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  button:focus-visible {
    outline: none;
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
