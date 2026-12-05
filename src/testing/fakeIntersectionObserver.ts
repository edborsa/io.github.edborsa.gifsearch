/**
 * A fake `IntersectionObserver` for tests (jsdom does no layout and has none).
 *
 * `installFakeIntersectionObserver()` stubs the global, then the test decides
 * which elements scroll into or out of view.
 */
import { vi } from 'vitest';

/** Test controls for the stubbed `IntersectionObserver`. */
export interface FakeViewport {
  /** Every element some live observer is watching. */
  observed(): Element[];
  /** Tells the observers watching these elements whether they are now in view. */
  scroll(elements: readonly Element[], inView: boolean): void;
}

/** Replaces the global `IntersectionObserver` until the test ends (vitest `unstubGlobals`). */
export function installFakeIntersectionObserver(): FakeViewport {
  const observers = new Set<FakeObserver>();

  class FakeObserver {
    readonly targets = new Set<Element>();

    constructor(private readonly callback: IntersectionObserverCallback) {
      observers.add(this);
    }

    observe(target: Element): void {
      this.targets.add(target);
    }

    disconnect(): void {
      this.targets.clear();
      observers.delete(this);
    }

    notify(elements: readonly Element[], inView: boolean): void {
      const entries = elements
        .filter((element) => this.targets.has(element))
        .map((target) => ({ target, isIntersecting: inView }) as IntersectionObserverEntry);
      if (entries.length > 0) this.callback(entries, this as unknown as IntersectionObserver);
    }
  }

  vi.stubGlobal('IntersectionObserver', FakeObserver);
  return {
    observed: () => [...observers].flatMap((observer) => [...observer.targets]),
    scroll(elements, inView) {
      [...observers].forEach((observer) => {
        observer.notify(elements, inView);
      });
    },
  };
}
