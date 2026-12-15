import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BOAT_TYPES, boatSetup } from "../../rules/boatType";
import type { BoatType } from "../../rules/boatType";
import { seats as seatsOf } from "../../rules/boatRules";
import { RaceBoat } from "./RaceBoat";
import type { RaceBoatData } from "./RaceBoat";
import { raceBoatLayout } from "./raceBoatLayout";
import { scrollTargetFor, SidewaysBoatStrip } from "./SidewaysBoatStrip";

const crewOf = (type: BoatType, colour: string | null = null, times?: Map<number, string>): RaceBoatData => ({
  setup: boatSetup(type, "stroke"),
  names: new Map(seatsOf(type).map((seat) => [seat, `Rower${seat}`])),
  colour,
  times,
});

describe("RaceBoat", () => {
  it.each(BOAT_TYPES)("draws a %s with a tag for every seat, as one image named stern to bow", (type) => {
    const boat = crewOf(type);
    const { container } = render(<RaceBoat boat={boat} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toMatch(/^Stern to bow: /);
    expect(container.querySelectorAll(".rb-tag-group")).toHaveLength(seatsOf(type).length);
    const layout = raceBoatLayout({ type });
    expect(svg?.getAttribute("width")).toBe(String(layout.width));
    expect(svg?.getAttribute("height")).toBe(String(layout.height));
  });

  it("namesTheCoxFirstAndYourSeatLast", () => {
    const { container } = render(<RaceBoat boat={crewOf("4+")} highlightSeat={3} />);
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toBe(
      "Stern to bow: cox Rower0, stroke Rower4, 3 Rower3, 2 Rower2, bow Rower1. You’re in seat 3 in this boat.",
    );
  });

  it("aSinglesOwnTagIsLeftOutAndYourRowerIsRinged", () => {
    const { container } = render(<RaceBoat boat={crewOf("1x")} highlightSeat={1} />);
    expect(container.querySelectorAll(".rb-tag-group")).toHaveLength(0);
    expect(container.querySelectorAll(".rb-ring-mine")).toHaveLength(1);
  });

  it("theBoatsColourIsSetInlineAndNothingIsAGradient", () => {
    const { container } = render(<RaceBoat boat={crewOf("2x", "#E5484D")} />);
    expect(container.querySelector(".rb-hull-edge")?.getAttribute("style")).toContain("rgb(229, 72, 77)");
    expect(container.querySelectorAll("linearGradient, radialGradient, [fill*='url(']")).toHaveLength(0);
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toMatch(/^Red 2x boat\./);
  });

  it("aBadColourDrawsThePlainBoat", () => {
    const { container } = render(<RaceBoat boat={crewOf("2x", "red")} />);
    expect(container.querySelector(".rb-shell")).not.toBeNull();
  });

  it("anEmptySeatHasNoRowerButItsTagReadsADash", () => {
    const boat = crewOf("4-");
    const names = new Map(boat.names);
    names.delete(2);
    const { container } = render(<RaceBoat boat={{ ...boat, names }} />);
    expect(container.querySelectorAll(".rb-tag-group")).toHaveLength(4);
    expect([...container.querySelectorAll(".rb-tag-name")].map((n) => n.textContent)).toContain("—");
    expect(container.querySelectorAll(".rb-kit-fill")).toHaveLength(3);
  });
});

describe("RaceBoat crewing", () => {
  it("everySeatIsANamedButtonOnTheHullAtLeast44Wide", () => {
    const onSeatTap = vi.fn();
    const boat = crewOf("4+");
    const names = new Map(boat.names);
    names.delete(3);
    render(<RaceBoat boat={{ ...boat, names, times: new Map([[1, "7:01"]]) }} selectedSeat={4} onSeatTap={onSeatTap}
      marks={new Map([[2, "none"]])} notes={new Map([[2, "Usually bow side"]])} />);
    expect(screen.getAllByRole("button")).toHaveLength(5);
    const stroke = screen.getByRole("button", { name: /^Stroke seat.*Rower4/ });
    expect(stroke.getAttribute("aria-pressed")).toBe("true");
    const layout = raceBoatLayout({ type: "4+", crewing: true });
    expect([stroke.style.width, stroke.style.height]).toEqual(["44px", "44px"]);
    expect(Number.parseFloat(stroke.style.top) + 22).toBeCloseTo(layout.geometry.centreY, 1);
    expect(screen.getByRole("button", { name: "Seat 3, bow side: empty" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Seat 2, stroke side: Rower2, hasn’t answered, usually bow side" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Bow seat.*Rower1, 2k 7:01$/ }));
    expect(onSeatTap).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: /^Cox/ }));
    expect(onSeatTap).toHaveBeenLastCalledWith(0);
  });

  it("namesAndTimesAreOnTagsThatPressTheirSeat", () => {
    const onSeatTap = vi.fn();
    const { container } = render(<RaceBoat boat={crewOf("8+", null, new Map([[8, "6:20"]]))} onSeatTap={onSeatTap} />);
    const tags = [...container.querySelectorAll(".rb-tag-press")];
    expect(tags).toHaveLength(9);
    const stroke = container.querySelector(".rb-tag-press[data-seat='8']")!;
    expect(stroke.textContent).toContain("ROWER8");
    expect(stroke.querySelector(".rb-tag-time")?.textContent).toBe("6:20");
    fireEvent.click(stroke);
    expect(onSeatTap).toHaveBeenCalledWith(8);
  });

  it("emptyAndChosenSeatsAreRingedAndTheUnansweredMarked", () => {
    const boat = crewOf("8+");
    const names = new Map(boat.names);
    names.delete(5);
    const { container } = render(<RaceBoat boat={{ ...boat, names }} selectedSeat={2} onSeatTap={() => undefined} marks={new Map([[3, "none"], [4, "cant"]])} />);
    const rings = [...container.querySelectorAll(".rb-ring-seat")];
    expect(rings).toHaveLength(2);
    expect(rings.filter((c) => c.getAttribute("stroke-dasharray") !== null)).toHaveLength(1);
    expect([...container.querySelectorAll(".rb-seat-mark")].map((m) => m.textContent)).toEqual(["?", "✕"]);
  });

  it.each(BOAT_TYPES)("theSeatsOfA %s DontOverlap", (type) => {
    const layout = raceBoatLayout({ type, crewing: true });
    const xs = layout.seatsSternToBow.map((seat) => layout.centreOfSeat(seat) ?? 0);
    for (let i = 1; i < xs.length; i += 1) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(44);
  });

  it("longNamesAreCutSoTagsInARowDontTouch", () => {
    const boat = crewOf("8+");
    const names = new Map([...boat.names.keys()].map((seat) => [seat, "Maximiliana-Rose"]));
    const times = new Map([...names.keys()].map((seat) => [seat, "7:01"]));
    const { container } = render(<RaceBoat boat={{ ...boat, names, times }} onSeatTap={() => undefined} />);
    const layout = raceBoatLayout({ type: "8+", crewing: true });
    for (const tag of container.querySelectorAll(".rb-tag-group .rb-tag")) expect(Number(tag.getAttribute("width"))).toBeLessThanOrEqual(layout.tagWidthMax);
    expect(container.querySelector(".rb-tag-name")?.textContent).toMatch(/^MAX.*…$/);
  });
});

describe("SidewaysBoatStrip", () => {
  it("givesAFunctionChildTheMeasuredWidth", () => {
    const seen: number[] = [];
    render(<SidewaysBoatStrip>{(w) => { seen.push(w); return <span>boat</span>; }}</SidewaysBoatStrip>);
    expect(seen[0]).toBe(0);
    expect(screen.getByText("boat")).toBeTruthy();
  });

  it("opensCentredOnTheSeatAsNearAsTheEndsAllow", () => {
    expect(scrollTargetFor(300, 200, 600)).toBe(200);
    expect(scrollTargetFor(50, 200, 600)).toBe(0);
    expect(scrollTargetFor(580, 200, 600)).toBe(400);
  });

  it("scrollsSidewaysWhenAnEightDoesNotFitAndCentresOnASeat", () => {
    const sizes = { clientWidth: 360, scrollWidth: 630 };
    const proto = HTMLElement.prototype;
    const client = Object.getOwnPropertyDescriptor(proto, "clientWidth");
    const scrollW = Object.getOwnPropertyDescriptor(proto, "scrollWidth");
    Object.defineProperty(proto, "clientWidth", { configurable: true, get: () => sizes.clientWidth });
    Object.defineProperty(proto, "scrollWidth", { configurable: true, get: () => sizes.scrollWidth });
    try {
      const { container } = render(<SidewaysBoatStrip centreOn={500}><RaceBoat boat={crewOf("8+")} /></SidewaysBoatStrip>);
      const scroller = container.querySelector(".rb-strip-scroll") as HTMLElement;
      expect(scroller.scrollLeft).toBe(scrollTargetFor(500, 360, 630));
      expect(scroller.getAttribute("tabindex")).toBe("0");
      expect(container.querySelector(".rb-strip-bar")).not.toBeNull();
    } finally {
      if (client) Object.defineProperty(proto, "clientWidth", client); else delete (proto as unknown as Record<string, unknown>).clientWidth;
      if (scrollW) Object.defineProperty(proto, "scrollWidth", scrollW); else delete (proto as unknown as Record<string, unknown>).scrollWidth;
    }
  });

  it("hasNoBarWhenTheBoatFits", () => {
    const { container } = render(<SidewaysBoatStrip><RaceBoat boat={crewOf("1x")} /></SidewaysBoatStrip>);
    expect(container.querySelector(".rb-strip-bar")).toBeNull();
  });
});
