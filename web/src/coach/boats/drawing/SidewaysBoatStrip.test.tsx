import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidewaysBoatStrip } from "./SidewaysBoatStrip";

let observed: Element[] = [];
let callback: () => void = () => {};

beforeEach(() => {
  observed = [];
  vi.stubGlobal("ResizeObserver", class {
    constructor(cb: () => void) { callback = cb; }
    observe(el: Element) { observed.push(el); }
    unobserve() {}
    disconnect() { observed = []; }
  });
});
afterEach(() => vi.unstubAllGlobals());

function sizes(scroller: HTMLElement, content: number, container: number) {
  Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: content });
  Object.defineProperty(scroller, "clientWidth", { configurable: true, value: container });
}

describe("the sideways strip", () => {
  it("watchesTheScrollerAndTheBoatInIt", () => {
    render(<SidewaysBoatStrip><div data-testid="boat" /></SidewaysBoatStrip>);
    const boat = screen.getByTestId("boat");
    expect(observed).toContain(boat);
    expect(observed).toContain(boat.parentElement);
  });

  it("aBoatThatChangesSizeUpdatesWhatOverflows", () => {
    const { rerender, container } = render(<SidewaysBoatStrip><div style={{ width: 300 }} /></SidewaysBoatStrip>);
    const scroller = container.querySelector(".rb-strip-scroll") as HTMLElement;
    sizes(scroller, 300, 400);
    callback();
    expect(container.querySelector(".rb-strip-bar")).toBeNull();
    // A longer boat (a new type): the content is wider than the strip, so the bar and keyboard scrolling appear.
    sizes(scroller, 900, 400);
    rerender(<SidewaysBoatStrip><div style={{ width: 900 }} /></SidewaysBoatStrip>);
    expect(container.querySelector(".rb-strip-bar")).not.toBeNull();
    expect(scroller).toHaveAttribute("tabindex", "0");
  });

  // The crash on the crewing page (React #185) when the boat type became an eight: the watcher's measurement was
  // still waiting when the page redrew straight away, so every redraw measured again from the stale size and the
  // strip kept redrawing itself until React stopped it.
  it("aBoatThatGrowsWhileTheWatcherIsWaitingSettlesInsteadOfLooping", async () => {
    let bump: () => void = () => {};
    function Page() {
      const [n, setN] = useState(0);
      bump = () => setN((v) => v + 1);
      return <SidewaysBoatStrip>{(width) => <div data-n={n} data-width={width} />}</SidewaysBoatStrip>;
    }
    const { container } = render(<Page />);
    const scroller = container.querySelector(".rb-strip-scroll") as HTMLElement;
    sizes(scroller, 606, 606);
    act(() => callback());
    // The boat grows; the watcher reports it (a normal update, not yet drawn) and the page redraws at once.
    sizes(scroller, 630, 606);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    callback();
    expect(() => flushSync(bump)).not.toThrow();
    await act(async () => {});
    errors.mockRestore();
    expect(container.querySelector(".rb-strip-bar")).not.toBeNull();
  });
});
