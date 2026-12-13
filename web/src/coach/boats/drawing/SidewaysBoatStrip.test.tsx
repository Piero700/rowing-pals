import { render, screen } from "@testing-library/react";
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
});
