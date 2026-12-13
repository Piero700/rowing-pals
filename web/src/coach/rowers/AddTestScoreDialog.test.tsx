import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AddTestScoreDialog } from "./AddTestScoreDialog";
import { testChoices } from "./declaredBests";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const clubTests = vi.fn();
const coachSetDeclaredBest = vi.fn();
vi.mock("./rowersService", () => ({
  clubTests: (...a: unknown[]) => clubTests(...a),
  coachSetDeclaredBest: (...a: unknown[]) => coachSetDeclaredBest(...a),
}));

const TODAY = new Date(2026, 9, 7, 14);
const onSaved = vi.fn();
const onClose = vi.fn();

function open() {
  return render(
    <>
      <button type="button">Opener</button>
      <AddTestScoreDialog rowerId="dan" rowerName="Dan Dale" clubId="c-1" today={TODAY} onSaved={onSaved} onClose={onClose} />
    </>,
  );
}
const labels = () => [...(screen.getByLabelText("Test") as HTMLSelectElement).options].map((o) => o.textContent);

beforeEach(() => {
  clubTests.mockReset().mockResolvedValue([]);
  coachSetDeclaredBest.mockReset().mockResolvedValue(undefined);
  onSaved.mockReset().mockResolvedValue(undefined);
  onClose.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("AddTestScoreDialog", () => {
  test("testChoices", async () => {
    clubTests.mockResolvedValue([
      { id: "t1", label: "Ergo 4 x 4", distanceM: 1000, durationMs: null },
      { id: "t2", label: "20 minutes", distanceM: null, durationMs: 1_200_000 },
    ]);
    open();
    await waitFor(() => expect(labels()).toEqual(["2k", "5k", "6k", "30′", "Ergo 4 x 4", "20 minutes"]));
    expect(testChoices([]).map((c) => c.label)).toEqual(["2k", "5k", "6k", "30′"]);
  });

  test("timeTypedInDurationField", () => {
    open();
    const time = screen.getByLabelText("Time");
    fireEvent.change(time, { target: { value: "7" } });
    fireEvent.change(time, { target: { value: "7:0" } });
    fireEvent.change(time, { target: { value: "7:05" } });
    expect(time).toHaveValue("7:05");
    // Whole tenths only, and letters never get in.
    fireEvent.change(time, { target: { value: "7:05.2" } });
    expect(time).toHaveValue("7:05.2");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(coachSetDeclaredBest).toHaveBeenCalledWith(expect.anything(), "dan", 2000, 425_200, "2026-10-07");
  });

  test("aTimedTestAsksForMetresAndFixesTheTime", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Test"), { target: { value: "30min" } });
    expect(screen.queryByLabelText("Time")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Metres"), { target: { value: "7,5a00" } });
    expect(screen.getByLabelText("Metres")).toHaveValue("7,500");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(coachSetDeclaredBest).toHaveBeenCalledWith(expect.anything(), "dan", 7500, 1_800_000, "2026-10-07"));
  });

  test("dateDefaultsToTodayAndStaysInRange", () => {
    open();
    const date = screen.getByLabelText("Date");
    expect(date).toHaveValue("2026-10-07");
    expect(date).toHaveAttribute("min", "2000-01-01");
    expect(date).toHaveAttribute("max", "2026-10-07");
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    fireEvent.change(date, { target: { value: "2026-10-08" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(date, { target: { value: "1999-12-31" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(date, { target: { value: "2026-09-14" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(coachSetDeclaredBest).toHaveBeenCalledWith(expect.anything(), "dan", 2000, 425_000, "2026-09-14");
  });

  test("savesWithRpc", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(coachSetDeclaredBest).toHaveBeenCalledWith(expect.anything(), "dan", 2000, 425_000, "2026-10-07");
    expect(onSaved).toHaveBeenCalledTimes(1);
    // A saved score closes without asking "Leave without saving?".
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("errorShownUnderSave", async () => {
    coachSetDeclaredBest.mockRejectedValue(new Error("You can only add scores for rowers you coach."));
    open();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You can only add scores for rowers you coach.");
    // Under Save, and the dialog stays with what was typed.
    expect(screen.getByRole("button", { name: "Save" }).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText("Time")).toHaveValue("7:05");
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test("escapeClosesAndAsksWhenThereAreChanges", () => {
    open();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(window.confirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(window.confirm).toHaveBeenCalledWith("Leave without saving?");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("focusStaysInTheDialog", () => {
    open();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    const cancel = screen.getByRole("button", { name: "Cancel" });
    cancel.focus();
    fireEvent.keyDown(cancel, { key: "Tab", shiftKey: true });
    // Shift+Tab from the first control (Cancel) wraps to the last (Save is disabled, so the date).
    expect(document.activeElement).toBe(dialog.querySelector("input[type=date]"));
    const last = [...dialog.querySelectorAll<HTMLElement>("button:not([disabled]), input, select")].pop() as HTMLElement;
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(cancel);
  });
});
