/**
 * Grid navigation: where the selection goes when the user presses an arrow key.
 */
import type { NavigationKey } from './host/host';

/** The keys that move the selection. */
export type ArrowKey = Exclude<NavigationKey, 'Enter'>;

/**
 * Returns the index selected after pressing `key` on the GIF at `index`, in a
 * grid of `count` GIFs laid out left to right in rows of `columns`.
 *
 * The selection stops at the grid's edges: Left and Right never wrap to another
 * row. Down from a tile with nothing directly below it (above the gap in a
 * partial last row) goes to the last GIF. An empty grid has no selection (-1).
 */
export function navigate(index: number, key: ArrowKey, columns: number, count: number): number {
  if (count === 0) return -1;
  const column = index % columns;
  switch (key) {
    case 'ArrowLeft':
      return column === 0 ? index : index - 1;
    case 'ArrowRight':
      return column === columns - 1 || index === count - 1 ? index : index + 1;
    case 'ArrowUp':
      return index < columns ? index : index - columns;
    case 'ArrowDown': {
      const nextRowStart = index - column + columns;
      return nextRowStart < count ? Math.min(index + columns, count - 1) : index;
    }
  }
}
