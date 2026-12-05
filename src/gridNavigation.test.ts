import { describe, expect, it } from 'vitest';
import { navigate, type ArrowKey } from './gridNavigation';

type Row = [from: number, key: ArrowKey, to: number];

// A full 3 × 4 grid (12 GIFs):
//   0  1  2  3
//   4  5  6  7
//   8  9 10 11
describe('navigate in a full grid (4 columns, 12 GIFs)', () => {
  it.each<Row>([
    // Top-left corner
    [0, 'ArrowUp', 0],
    [0, 'ArrowLeft', 0],
    [0, 'ArrowRight', 1],
    [0, 'ArrowDown', 4],
    // Top-right corner
    [3, 'ArrowUp', 3],
    [3, 'ArrowRight', 3],
    [3, 'ArrowLeft', 2],
    [3, 'ArrowDown', 7],
    // Bottom-left corner
    [8, 'ArrowDown', 8],
    [8, 'ArrowLeft', 8],
    [8, 'ArrowUp', 4],
    [8, 'ArrowRight', 9],
    // Bottom-right corner
    [11, 'ArrowDown', 11],
    [11, 'ArrowRight', 11],
    [11, 'ArrowUp', 7],
    [11, 'ArrowLeft', 10],
    // Top edge
    [1, 'ArrowUp', 1],
    // Bottom edge
    [9, 'ArrowDown', 9],
    // Left edge: Left does not wrap to the previous row
    [4, 'ArrowLeft', 4],
    // Right edge: Right does not wrap to the next row
    [7, 'ArrowRight', 7],
    // Interior
    [5, 'ArrowUp', 1],
    [5, 'ArrowDown', 9],
    [5, 'ArrowLeft', 4],
    [5, 'ArrowRight', 6],
  ])('from %i, %s goes to %i', (from, key, to) => {
    expect(navigate(from, key, 4, 12)).toBe(to);
  });
});

// A grid with a partial last row (10 GIFs):
//   0  1  2  3
//   4  5  6  7
//   8  9
describe('navigate in a grid with a partial last row (4 columns, 10 GIFs)', () => {
  it.each<Row>([
    // Down onto a tile below
    [4, 'ArrowDown', 8],
    [5, 'ArrowDown', 9],
    // Down where the last row has no tile below goes to the last GIF
    [6, 'ArrowDown', 9],
    [7, 'ArrowDown', 9],
    // The last GIF is a corner: no tile to its right or below
    [9, 'ArrowRight', 9],
    [9, 'ArrowDown', 9],
    [9, 'ArrowUp', 5],
    [9, 'ArrowLeft', 8],
    // The partial row's first tile
    [8, 'ArrowDown', 8],
    [8, 'ArrowLeft', 8],
    [8, 'ArrowUp', 4],
    // Up from the row above the partial row is unaffected
    [6, 'ArrowUp', 2],
  ])('from %i, %s goes to %i', (from, key, to) => {
    expect(navigate(from, key, 4, 10)).toBe(to);
  });
});

describe('navigate in a single row (4 columns, 3 GIFs)', () => {
  it.each<Row>([
    [0, 'ArrowUp', 0],
    [0, 'ArrowDown', 0],
    [1, 'ArrowDown', 1],
    [2, 'ArrowRight', 2],
    [2, 'ArrowLeft', 1],
  ])('from %i, %s goes to %i', (from, key, to) => {
    expect(navigate(from, key, 4, 3)).toBe(to);
  });
});

describe('navigate with a single GIF', () => {
  it.each<ArrowKey>(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])(
    '%s stays on it',
    (key) => {
      expect(navigate(0, key, 4, 1)).toBe(0);
    },
  );
});

describe('navigate in an empty grid', () => {
  it.each<ArrowKey>(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])(
    '%s selects nothing',
    (key) => {
      expect(navigate(-1, key, 4, 0)).toBe(-1);
    },
  );
});
