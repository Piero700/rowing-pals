import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider, useNavigate } from "react-router-dom";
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

let router: ReturnType<typeof createMemoryRouter>;

function Dialog() {
  const navigate = useNavigate();
  return (
    <AddTestScoreDialog
      rowerId="dan" rowerName="Dan Dale" clubId="c-1" today={TODAY} onSaved={onSaved}
      onClose={() => { onClose(); navigate("/rowers/dan"); }}
    />
  );
}

function open() {
  router = createMemoryRouter(
    [
      { path: "/rowers/dan", element: <><button type="button">Opener</button><p>Dan’s page</p></> },
      { path: "/rowers/dan/test/new", element: <><button type="button">Opener</button><Dialog /></> },
    ],
    { initialEntries: ["/rowers/dan", "/rowers/dan/test/new"], initialIndex: 1 },
  );
  return render(<RouterProvider router={router} />);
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

  test("escapeClosesAndOnlyAsksWhenAScoreIsTyped", async () => {
    open();
    // Opening and changing the test or date is no change: Escape closes without asking.
    fireEvent.change(screen.getByLabelText("Test"), { target: { value: "5k" } });
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(await screen.findByText("Dan’s page")).toBeInTheDocument();
  });

  test("leavingWithATypedScoreAsks", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(window.confirm).toHaveBeenCalledWith("Leave without saving?"));
    // Said no: the form stays, with the time.
    expect(screen.getByLabelText("Time")).toHaveValue("7:05");
    expect(router.state.location.pathname).toBe("/rowers/dan/test/new");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/rowers/dan"));
  });

  test("browserBackWithATypedScoreAsksFirst", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "7:05" } });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    await act(async () => { await router.navigate(-1); });
    expect(window.confirm).toHaveBeenCalledWith("Leave without saving?");
    expect(router.state.location.pathname).toBe("/rowers/dan/test/new");
    const warn = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(warn);
    expect(warn.defaultPrevented).toBe(true);
    await act(async () => { await router.navigate(-1); });
    await waitFor(() => expect(router.state.location.pathname).toBe("/rowers/dan"));
  });

  test("focusStartsOnTestAndStaysInTheDialogEvenAfterAClickElsewhere", () => {
    open();
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(screen.getByLabelText("Test"));
    // Click the page behind: focus goes to the body; Tab brings it back inside, Shift+Tab to the last control.
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(dialog.querySelector("input[type=date]"));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  test("escapeStillClosesAfterAClickOnTheCardBehind", async () => {
    open();
    fireEvent.mouseDown(document.body);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  test("focusGoesBackToTheOpener", () => {
    function Host() {
      const [shown, setShown] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setShown(true)}>Opener</button>
          {shown && <AddTestScoreDialog rowerId="dan" rowerName="Dan Dale" clubId="c-1" today={TODAY} onSaved={onSaved} onClose={() => setShown(false)} />}
        </>
      );
    }
    render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Host /> }])} />);
    const opener = screen.getByRole("button", { name: "Opener" });
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(screen.getByLabelText("Test"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(opener);
  });

  test("anOutOfRangeDistanceOrTimeIsSaidWithTheDatabasesWords", () => {
    open();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "5" } });
    expect(screen.getByText("The time must be between 10 seconds and 10 hours.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Test"), { target: { value: "30min" } });
    fireEvent.change(screen.getByLabelText("Metres"), { target: { value: "50" } });
    expect(screen.getByText("The distance must be between 100 and 100,000 metres.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Metres"), { target: { value: "7500" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-10-08" } });
    expect(screen.getByText("The date must be between 1 January 2000 and today.")).toBeInTheDocument();
  });

  test("clubTestsSayWhatTheyWillDo", async () => {
    clubTests.mockResolvedValue([
      { id: "t1", label: "3k", distanceM: 3000, durationMs: null },
      { id: "t2", label: "20 minutes", distanceM: null, durationMs: 1_200_000 },
    ]);
    open();
    expect(screen.getByText(/test board marked ENTERED/)).toBeInTheDocument();
    await waitFor(() => expect(labels()).toContain("3k"));
    // A club test with no standard key is not on a board.
    fireEvent.change(screen.getByLabelText("Test"), { target: { value: "club:t1" } });
    expect(screen.getByText("Added to Dan’s bests and counted in their prediction. Not on a test board. To replace it, delete the old score first.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Test"), { target: { value: "club:t2" } });
    expect(screen.getByText(/Not on a test board/)).toBeInTheDocument();
    // Typed metres that are a standard distance count as that test.
    fireEvent.change(screen.getByLabelText("Metres"), { target: { value: "5000" } });
    expect(screen.getByText("This will count as their 5k.")).toBeInTheDocument();
    expect(screen.getByText(/test board marked ENTERED/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Metres"), { target: { value: "4800" } });
    expect(screen.queryByText(/This will count/)).not.toBeInTheDocument();
  });
});
