/**
 * Records `scrollIntoView` calls in tests (jsdom does no layout, so
 * src/testing/jsdomSetup.ts makes the real one a no-op).
 */
import { vi } from 'vitest';

/** One recorded `scrollIntoView` call. */
export interface FakeScroll {
  readonly element: Element;
  readonly options: boolean | ScrollIntoViewOptions | undefined;
}

/** Test controls for the spied-on `scrollIntoView`. */
export interface FakeScrolling {
  /** Every call so far, oldest first. */
  calls(): FakeScroll[];
}

/** Spies on `scrollIntoView` until the test ends (vitest `restoreMocks`). */
export function installFakeScrollIntoView(): FakeScrolling {
  const spy = vi.spyOn(Element.prototype, 'scrollIntoView');
  return {
    calls: () =>
      spy.mock.calls.map(([options], index) => ({
        element: spy.mock.contexts[index] as Element,
        options,
      })),
  };
}
