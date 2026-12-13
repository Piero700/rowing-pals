// The Python behaviours the port leans on (PythonParity.swift), checked where JavaScript's obvious equivalent differs.

import { CalendarDays, formatFixed, pyFloorDiv, pyG, pyRound, stableSorted } from "./pythonParity";
import { makeSessionInput, predict } from "./index";

describe("Python parity", () => {
  it("round ties to even on the exact binary value", () => {
    expect(pyRound(0.25, 1)).toBe(0.2); // toFixed gives 0.3
    expect(pyRound(0.75, 1)).toBe(0.8);
    expect(pyRound(2.5, 0)).toBe(2);
    expect(pyRound(-2.5, 0)).toBe(-2);
    expect(pyRound(-0.75, 1)).toBe(-0.8); // Math.round(-7.5) / 10 gives -0.7
    expect(pyRound(2.675, 2)).toBe(2.67); // 2.675 is just below the tie in binary
    expect(pyRound(419.96, 1)).toBe(420);
  });

  it("formats as printf does", () => {
    expect(formatFixed(59.9, 1).padStart(4, "0")).toBe("59.9");
    expect(formatFixed(0.4, 1).padStart(4, "0")).toBe("00.4");
    expect(formatFixed(-0.04, 1)).toBe("-0.0");
    expect(formatFixed(12.5, 0)).toBe("12");
    expect(formatFixed(13.5, 0)).toBe("14");
  });

  it("formats %g as Python does", () => {
    expect(pyG(70)).toBe("70");
    expect(pyG(72.5)).toBe("72.5");
    expect(pyG(1234567)).toBe("1.23457e+06");
    expect(pyG(0.00001)).toBe("1e-05");
  });

  it("floor-divides as Python does", () => {
    expect(pyFloorDiv(419.9, 60)).toBe(6);
    expect(pyFloorDiv(-1, 60)).toBe(-1);
  });

  it("sorts stably", () => {
    const sorted = stableSorted([{ k: 1, i: 0 }, { k: 0, i: 1 }, { k: 1, i: 2 }, { k: 0, i: 3 }], (a, b) => a.k < b.k);
    expect(sorted.map((x) => x.i)).toEqual([1, 3, 0, 2]);
  });

  it("counts calendar days across the October clock change", () => {
    // 25 Oct 2026 is 25 hours long in London.
    expect(CalendarDays.number(new Date(2026, 9, 26)) - CalendarDays.number(new Date(2026, 9, 25))).toBe(1);
    expect(CalendarDays.number(new Date(2026, 9, 26, 0, 30)) - CalendarDays.number(new Date(2026, 9, 24, 23, 30))).toBe(2);
    expect(CalendarDays.number(new Date(2026, 2, 30)) - CalendarDays.number(new Date(2026, 2, 28))).toBe(2);
    expect(CalendarDays.iso(new Date(2026, 9, 25, 23, 59))).toBe("2026-10-25");
  });

  it("dates a piece 14 days back across the clock change", () => {
    const prediction = predict(
      [makeSessionInput({ id: "a", date: new Date(2026, 9, 20, 7, 0), distanceM: 2000, tag: "AN", timeS: 420 })],
      2000,
      new Date(2026, 10, 3, 18, 0),
    );
    expect(prediction.anchor?.daysAgo).toBe(14);
    expect(prediction.anchor?.date).toBe("2026-10-20");
    expect(prediction.generatedForDate).toBe("2026-11-03");
  });
});
