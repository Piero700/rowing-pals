import { fireEvent, render, screen, within } from "@testing-library/react";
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
  it("hasANamedButtonPerSeatThatCallsBackAndIsAtLeast44High", () => {
    const onSeatTap = vi.fn();
    const boat = crewOf("4+");
    const names = new Map(boat.names);
    names.delete(3);
    render(<RaceBoat boat={{ ...boat, names, times: new Map([[1, "7:01"]]) }} selectedSeat={4} onSeatTap={onSeatTap} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(5);
    const stroke = screen.getByRole("button", { name: /^Stroke seat.*Rower4/ });
    expect(stroke.getAttribute("aria-pressed")).toBe("true");
    expect(Number.parseFloat(stroke.style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(screen.getByRole("button", { name: "Seat 3, bow side: empty" })).toBeTruthy();
    const bow = screen.getByRole("button", { name: /^Bow seat.*Rower1, 2k 7:01$/ });
    expect(within(bow).getByText("7:01").className).toContain("num");
    fireEvent.click(bow);
    expect(onSeatTap).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: /^Cox/ }));
    expect(onSeatTap).toHaveBeenLastCalledWith(0);
  });

  it("isDrawnLargerWithoutTagsAndWithRingsOnEmptyAndChosenSeats", () => {
    const boat = crewOf("8+");
    const names = new Map(boat.names);
    names.delete(5);
    const { container } = render(<RaceBoat boat={{ ...boat, names }} selectedSeat={2} onSeatTap={() => undefined} />);
    expect(container.querySelectorAll(".rb-tag-group")).toHaveLength(0);
    expect(container.querySelectorAll(".rb-ring-seat")).toHaveLength(2);
    const dashed = [...container.querySelectorAll(".rb-ring-seat")].filter((c) => c.getAttribute("stroke-dasharray") !== null);
    expect(dashed).toHaveLength(1);
    const layout = raceBoatLayout({ type: "8+", crewing: true });
    expect(container.querySelector("svg")?.getAttribute("width")).toBe(String(layout.width));
    expect(Number.parseFloat((container.querySelector(".rb") as HTMLElement).style.height)).toBeCloseTo(layout.height + layout.crewButtonsHeight, 1);
  });

  it("aSingleHasOneRowOfButtons", () => {
    render(<RaceBoat boat={crewOf("1x")} onSeatTap={() => undefined} />);
    const button = screen.getByRole("button", { name: /^Seat: Rower1/ });
    expect(button.style.width).toBe("84px");
  });

  it("keepsTheSeatButtonsOnTheirOwnRowsWithoutOverlap", () => {
    const layout = raceBoatLayout({ type: "8+", crewing: true });
    for (let row = 0; row < 2; row += 1) {
      const sameRow = layout.seatsSternToBow.filter((_, i) => i % 2 === row);
      const lefts = sameRow.map((s) => (layout.centreOfSeat(s) ?? 0) - layout.crewButtonWidth / 2);
      for (let i = 1; i < lefts.length; i += 1) expect((lefts[i] ?? 0) - (lefts[i - 1] ?? 0)).toBeGreaterThanOrEqual(layout.crewButtonWidth);
    }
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
