import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WorkoutPiece } from "../rules/calendarTypes";
import { PieceEditor } from "./PieceEditor";

function open(original: WorkoutPiece | null = null) {
  const onSave = vi.fn(), onCancel = vi.fn(), onRemove = vi.fn();
  render(<PieceEditor original={original} onSave={onSave} onCancel={onCancel} onRemove={original ? onRemove : null} />);
  return { onSave, onCancel, onRemove };
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const done = () => fireEvent.click(screen.getByRole("button", { name: "Done" }));

describe("the piece editor", () => {
  it("rateRangeTenToSeventy", () => {
    const { onSave } = open();
    type("Distance", "2000");
    type("Rate from", "9");
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid rate: enter a rate between 10 and 70.");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    type("Rate from", "71");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    type("Rate from", "10");
    type("Rate to", "70");
    expect(screen.queryByRole("alert")).toBeNull();
    done();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rateMin: 10, rateMax: 70 }));
  });

  it("a rate from above the rate to is refused", () => {
    open();
    type("Distance", "2000");
    type("Rate from", "30");
    type("Rate to", "24");
    expect(screen.getByRole("alert")).toHaveTextContent("The first rate is above the second.");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  });

  it("a single rate is the whole band", () => {
    const { onSave } = open();
    type("Distance", "500");
    type("Rate from", "28");
    done();
    expect(onSave).toHaveBeenCalledWith({ kind: "distance", value: 500, reps: 1, restMs: null, rateMin: 28, rateMax: 28, splitMs: null });
  });

  it("splitAutoOrTyped", () => {
    const { onSave } = open();
    type("Distance", "2000");
    expect(screen.getByLabelText("Split")).toHaveAttribute("placeholder", "Auto");
    done();
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ splitMs: null }));
    type("Split", "142");
    expect(screen.getByLabelText("Split")).toHaveValue("1:42");
    done();
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ splitMs: 102_000 }));
  });

  it("a split outside 1:00 to 5:00 is refused", () => {
    open();
    type("Distance", "2000");
    type("Split", "030");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a split between 1:00 and 5:00.");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  });

  it("a time piece is typed in DurationField, with its rest", () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole("radio", { name: "Time" }));
    type("Time", "2000");
    expect(screen.getByLabelText("Time")).toHaveValue("20:00");
    type("Rest", "500");
    expect(screen.getByLabelText("Rest")).toHaveValue("5:00");
    fireEvent.click(screen.getByRole("button", { name: "More reps" }));
    done();
    expect(onSave).toHaveBeenCalledWith({ kind: "time", value: 1_200_000, reps: 2, restMs: 300_000, rateMin: null, rateMax: null, splitMs: null });
  });

  it("a distance outside 100 to 100,000 m is refused", () => {
    open();
    type("Distance", "50");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a distance between 100 and 100,000 m.");
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
  });

  it("opens an existing piece with its values and can remove it", () => {
    const { onRemove } = open({ kind: "distance", value: 500, reps: 4, restMs: 60_000, rateMin: 30, rateMax: 32, splitMs: 100_000 });
    expect(screen.getByLabelText("Distance")).toHaveValue("500");
    expect(screen.getByLabelText("Rest")).toHaveValue("1:00");
    expect(screen.getByLabelText("Rate from")).toHaveValue("30");
    expect(screen.getByLabelText("Split")).toHaveValue("1:40");
    fireEvent.click(screen.getByRole("button", { name: "Remove piece" }));
    expect(onRemove).toHaveBeenCalled();
  });
});
