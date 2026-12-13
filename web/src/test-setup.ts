import "@testing-library/jest-dom/vitest";

// jsdom has no matchMedia; the coach shell reads it. Tests that need a narrow window mock useWide instead.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}
