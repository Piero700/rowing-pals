import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import type { OverTimeLine } from "./compareModel";
import { OverTimeChart } from "./OverTimeChart";

const days = [0, 1, 2, 3].map((w) => new Date(2026, 8, 9 + 7 * w));
const line = (id: string, slot: number, seconds: number[], tests: OverTimeLine["tests"] = []): OverTimeLine =>
  ({ id, name: `${id} Smith`, firstName: id, slot, points: seconds.map((s, i) => ({ day: days[i], seconds: s })), tests });

describe("OverTimeChart", () => {
  test("theTimesUpTheSideAreMinutesAndSecondsWithTheFastestAtTheTop", () => {
    render(<OverTimeChart lines={[line("Ann", 0, [425, 424, 422, 421])]} days={days} />);
    const ticks = [...document.querySelectorAll<SVGTextElement>('.ot-axis[text-anchor="end"]')];
    expect(ticks.length).toBeGreaterThan(1);
    for (const t of ticks) expect(t.textContent).toMatch(/^\d:\d\d$/);
    const byHeight = [...ticks].sort((a, b) => Number(a.getAttribute("y")) - Number(b.getAttribute("y"))).map((t) => t.textContent ?? "");
    expect(byHeight).toEqual([...byHeight].sort());
    expect(screen.getByText("30 Sep", { selector: ".ot-axis" })).toBeInTheDocument();
  });

  test("sixAreNamedAtTheirEndsAndASeventhTurnsTheNamesIntoALegend", () => {
    const lines = Array.from({ length: 7 }, (_, i) => line(`R${i}`, i, [420 + i, 419 + i]));
    const { rerender } = render(<OverTimeChart lines={lines.slice(0, 6)} days={days} />);
    expect(screen.getByTestId("line-end-R5")).toHaveTextContent("R5 7:04");
    expect(screen.queryByRole("list", { name: "Lines" })).toBeNull();
    rerender(<OverTimeChart lines={lines} days={days} />);
    expect(screen.queryByTestId("line-end-R5")).toBeNull();
    expect(within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem")).toHaveLength(7);
  });

  test("aTestIsADiamondWithItsKeyAndTheArrowKeysReadAWeek", () => {
    render(<OverTimeChart lines={[line("Ann", 0, [425, 424, 422, 421], [{ day: new Date(2026, 8, 14), seconds: 423 }])]} days={days} />);
    expect(document.querySelectorAll(".ot-test")).toHaveLength(1);
    expect(screen.getByText("2k test from a photo")).toBeInTheDocument();
    const plot = screen.getByRole("group", { name: /Predicted 2k by week/ });
    fireEvent.keyDown(plot, { key: "ArrowRight" });
    fireEvent.keyDown(plot, { key: "ArrowRight" });
    expect(screen.getByRole("status")).toHaveTextContent("16 SepAnn 7:04Ann’s test, 14 Sep: 7:03");
  });

  test("aRowerWithNothingToDrawIsNamedUnderTheChart", () => {
    render(<OverTimeChart lines={[line("Ann", 0, [425, 424]), line("Bea", 1, [])]} days={days} />);
    expect(screen.getByText("No prediction in this period: Bea Smith.")).toBeInTheDocument();
  });
});
