/**
 * Vitest setup (see vitest.config.ts): fills in browser APIs jsdom lacks
 * because it does no layout, so every component test can render the grid.
 *
 * Tests that assert scrolling spy on it with `installFakeScrollIntoView()`.
 */
Element.prototype.scrollIntoView = function scrollIntoView() {
  // No layout in jsdom, so there is nothing to scroll.
};
