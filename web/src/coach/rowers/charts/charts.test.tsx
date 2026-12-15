import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TargetBar } from "./TargetBar";
import { VolumeBars } from "./VolumeBars";
import { ZoneMixBar } from "./ZoneMixBar";

const starts = Array.from({ length: 8 }, (_, i) => new Date(2026, 7, 17 + 7 * i));

describe("VolumeBars", () => {
  it("scalesEveryBarToTheTallestWeekAndMarksThisWeek", () => {
    render(<VolumeBars weeks={[0, 10_000, 20_000, 0, 0, 0, 0, 40_000]} weekStarts={starts} />);
    const bars = Array.from(document.querySelectorAll<HTMLElement>(".rc-volume-bar"));
    expect(bars.map((b) => b.style.height)).toEqual(["0%", "25%", "50%", "0%", "0%", "0%", "0%", "100%"]);
    expect(bars[7]).toHaveClass("rc-volume-bar-now");
    expect(bars[1]).not.toHaveClass("rc-volume-bar-now");
    expect(screen.getByRole("img", { name: "Week of 17 August: 0 metres" })).toBeInTheDocument();
    // Round km up the side: nothing, half and the top.
    expect(document.querySelector(".rc-volume-scale")).toHaveTextContent("40 km200");
    // The first week's date under the left, "This week" under the right.
    expect(document.querySelector(".rc-volume-axis")).toHaveTextContent("17 AugThis week");
  });

  it("saysSoWithNoSessions", () => {
    render(<VolumeBars weeks={Array(8).fill(0)} weekStarts={starts} />);
    expect(screen.getByText("No erg posts in the last 8 weeks.")).toBeInTheDocument();
  });
});

describe("ZoneMixBar", () => {
  it("drawsOnlyZonesWithMetresAndLegendsEveryZone", () => {
    render(<ZoneMixBar shares={[{ zone: "UT2", share: 0.6 }, { zone: "UT1", share: 0 }, { zone: "AT", share: 0.4 }]} />);
    expect(document.querySelectorAll(".rc-zone-bar > span")).toHaveLength(2);
    expect(screen.getByText("60%")).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("saysSoWithNoZonedSessions", () => {
    render(<ZoneMixBar shares={[]} />);
    expect(screen.getByText("No erg posts with a zone in the last 4 weeks.")).toBeInTheDocument();
  });
});

describe("TargetBar", () => {
  it("neverRunsPastFullOrDividesByNoTarget", () => {
    const { container, rerender } = render(<TargetBar metres={90_000} target={70_000} behind={false} />);
    expect((container.querySelector(".rc-target-fill") as HTMLElement).style.width).toBe("100%");
    rerender(<TargetBar metres={5_000} target={0} behind={false} />);
    expect((container.querySelector(".rc-target-fill") as HTMLElement).style.width).toBe("0%");
  });
});
