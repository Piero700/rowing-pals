import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice } from "../rules/testFixtures";
import { CoachShell } from "../shell/CoachShell";
import { PracticeEditor } from "./PracticeEditor";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});

const svc = vi.hoisted(() => ({
  loadSquads: vi.fn(), loadMembers: vi.fn(), loadPractice: vi.fn(), lastInSeries: vi.fn(),
  savePracticeWithPlan: vi.fn(), setPracticePlan: vi.fn(), cancelPractice: vi.fn(), loadMonth: vi.fn(), loadNextWeek: vi.fn(),
}));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc }));
import { PlanNotSavedError } from "./calendarService";
import { VersionProvider } from "../version/VersionContext";

const squads = [{ id: "s-1", name: "Senior men", memberIds: ["m1", "m2"] }, { id: "s-2", name: "Novice women", memberIds: ["m3"] }];
const members = ["m1", "m2", "m3", "m4"].map((id) => ({ id, displayName: id, side: null, gender: null, category: null }));

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
async function open(path: string) {
  const router = createMemoryRouter(
    [{ path: "/calendar/practice/new", element: <><PracticeEditor clubId="c-1" /><Where /></> },
      { path: "/calendar/practice/:id", element: <><PracticeEditor clubId="c-1" /><Where /></> },
      { path: "/calendar/:day", element: <Where /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Starts");
  return router;
}
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  guard.mockReset();
  svc.loadSquads.mockResolvedValue(squads);
  svc.loadMembers.mockResolvedValue(members);
  svc.lastInSeries.mockResolvedValue(null);
  svc.savePracticeWithPlan.mockResolvedValue("p-new");
  wide = true;
  svc.loadMonth.mockResolvedValue({
    weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
    events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
  });
  svc.loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
});

describe("a new practice", () => {
  it("newPracticeDefaults", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    expect(screen.getByRole("heading", { level: 1, name: "New practice" })).toBeInTheDocument();
    expect(field("Starts").value).toBe("06:30");
    expect(field("Ends").value).toBe("08:30");
    expect(field("Date").value).toBe("2026-12-14");
    expect(screen.getByText("On Mondays")).toBeInTheDocument();
    const every = screen.getByRole("checkbox", { name: "Every week" });
    expect(every).not.toBeChecked();
    expect(screen.queryByLabelText("Until")).not.toBeInTheDocument();
    fireEvent.click(every);
    expect(field("Until").value).toBe("2027-02-08");
    expect(screen.getByRole("checkbox", { name: "Remind rowers" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Whole club" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("4 rowers are notified. Editing or cancelling this practice or its series notifies them again.")).toBeInTheDocument();
  });

  it("startsMovesEnds", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("Starts"), { target: { value: "07:00" } });
    expect(field("Ends").value).toBe("09:00");
  });

  it("anEndBeforeTheStartShowsTheProblemAndStopsSave", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("Ends"), { target: { value: "06:00" } });
    expect(screen.getByText("It has to end after it starts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("squadsCountTheirOwnRowersAndWholeClubClearsThem", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.click(await screen.findByRole("button", { name: "Senior men" }));
    expect(screen.getByText(/^2 rowers are notified/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novice women" }));
    expect(screen.getByText(/^3 rowers are notified/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Whole club" }));
    expect(screen.getByText(/^4 rowers are notified/)).toBeInTheDocument();
  });

  it("savesTheDraftAndReturnsToTheDay", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("What"), { target: { value: "Water" } });
    fireEvent.click(screen.getByRole("button", { name: "Senior men" }));
    save();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    const [client, id, rest, draft, plan, rounds] = svc.savePracticeWithPlan.mock.calls[0];
    expect(client).toEqual({ tag: "client" });
    expect([id, rest, plan, rounds]).toEqual([null, false, [], 1]);
    expect(draft).toMatchObject({
      title: "Water", startsAt: at(2026, 12, 14, 6, 30), endsAt: at(2026, 12, 14, 8, 30), squadIds: ["s-1"],
      repeatUntil: null, remind: true, kind: "practice",
    });
  });

  it("quickPicksFillWhat", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.click(screen.getByRole("button", { name: "Erg" }));
    expect(field("What").value).toBe("Erg");
    expect(screen.queryByRole("button", { name: "Circuits" })).not.toBeInTheDocument();
  });

  it("aDatabaseErrorShowsAsItComesAndKeepsTheForm", async () => {
    svc.savePracticeWithPlan.mockRejectedValue(new Error("Pick at least one day."));
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("Place"), { target: { value: "Boathouse" } });
    save();
    expect(await screen.findByText("Couldn’t save the practice. Pick at least one day.")).toBeInTheDocument();
    expect(field("Place").value).toBe("Boathouse");
  });
});

describe("a weights or mixed session", () => {
  it("newWeightsStartsWithItsTitleAndNeedsAnExercise", async () => {
    await open("/calendar/practice/new?day=2026-12-14&kind=weights");
    expect(screen.getByRole("heading", { level: 1, name: "New weights session" })).toBeInTheDocument();
    expect(field("What").value).toBe("Weights");
    expect(screen.getByText("Add at least one exercise.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Water" })).not.toBeInTheDocument();
  });

  it("planNotSavedShowsRetry", async () => {
    svc.savePracticeWithPlan.mockRejectedValue(new PlanNotSavedError("p-77", "plan column missing"));
    svc.setPracticePlan.mockResolvedValue(undefined);
    await open("/calendar/practice/new?day=2026-12-14&kind=mixed");
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    fireEvent.click(screen.getByRole("button", { name: "Core" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Fewer rounds" }));
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    save();
    expect(await screen.findByText("The practice is saved but its plan isn't. Try again.")).toBeInTheDocument();
    expect(screen.getByText("plan column missing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    expect(svc.savePracticeWithPlan).toHaveBeenCalledTimes(1);
    expect(svc.setPracticePlan).toHaveBeenCalledTimes(1);
    const [, id, scope, kind, plan, rounds] = svc.setPracticePlan.mock.calls[0];
    expect([id, scope, kind, rounds]).toEqual(["p-77", true, "mixed", 3]);
    expect(plan).toHaveLength(1);
  });

  it("aFailedRetryStaysOnTheRetryMessage", async () => {
    svc.savePracticeWithPlan.mockRejectedValue(new PlanNotSavedError("p-77", "first"));
    svc.setPracticePlan.mockRejectedValue(new Error("second"));
    await open("/calendar/practice/new?day=2026-12-14&kind=weights");
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    fireEvent.click(screen.getByRole("button", { name: "Core" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    save();
    await screen.findByRole("button", { name: "Retry" });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("second")).toBeInTheDocument();
    expect(screen.getByText("The practice is saved but its plan isn't. Try again.")).toBeInTheDocument();
  });
});

describe("an existing practice", () => {
  const series = () => practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water", place: "Boathouse", series: true, squadIds: ["s-2"] });

  it("opensFilledInWithTheSeriesUntil", async () => {
    svc.loadPractice.mockResolvedValue(series());
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    await open("/calendar/practice/p-1");
    expect(screen.getByRole("heading", { level: 1, name: "Edit practice" })).toBeInTheDocument();
    expect(field("What").value).toBe("Water");
    expect(field("Date")).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Every week" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Every week" })).toBeDisabled();
    expect(field("Until").value).toBe("2027-01-25");
    expect(field("Until")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Novice women" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Everyone it’s for is notified when you save or cancel it.")).toBeInTheDocument();
  });

  it("editingSeriesAsksWhich", async () => {
    svc.loadPractice.mockResolvedValue(series());
    await open("/calendar/practice/p-1");
    fireEvent.change(field("Place"), { target: { value: "Gym" } });
    save();
    const dialog = screen.getByRole("dialog", { name: "Save the change for" });
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "This practice only", "This and the rest of the series", "Cancel",
    ]);
    expect(svc.savePracticeWithPlan).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "This and the rest of the series" }));
    await waitFor(() => expect(svc.savePracticeWithPlan).toHaveBeenCalled());
    const [, id, rest, draft] = svc.savePracticeWithPlan.mock.calls[0];
    expect([id, rest]).toEqual(["p-1", true]);
    expect(draft).toMatchObject({ place: "Gym", repeatUntil: null });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
  });

  it("thisPracticeOnlySavesJustThisOne", async () => {
    svc.loadPractice.mockResolvedValue(series());
    await open("/calendar/practice/p-1");
    save();
    fireEvent.click(screen.getByRole("button", { name: "This practice only" }));
    await waitFor(() => expect(svc.savePracticeWithPlan).toHaveBeenCalled());
    expect(svc.savePracticeWithPlan.mock.calls[0][2]).toBe(false);
  });

  it("aPracticeNotInASeriesSavesWithoutAsking", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), { id: "p-2" }));
    await open("/calendar/practice/p-2");
    save();
    await waitFor(() => expect(svc.savePracticeWithPlan).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Every week" })).not.toBeInTheDocument();
  });

  it("cancelThisPracticeConfirmsThenCancelsJustIt", async () => {
    svc.loadPractice.mockResolvedValue(series());
    svc.cancelPractice.mockResolvedValue(undefined);
    await open("/calendar/practice/p-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancel this practice" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this practice?" });
    expect(within(dialog).getByText("It comes off the calendar. Everyone it’s for is notified.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel practice" }));
    await waitFor(() => expect(svc.cancelPractice).toHaveBeenCalledWith({ tag: "client" }, "p-1", false));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
  });

  it("cancelTheWholeSeriesCancelsTheRest", async () => {
    svc.loadPractice.mockResolvedValue(series());
    svc.cancelPractice.mockResolvedValue(undefined);
    await open("/calendar/practice/p-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancel the whole series" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel the whole series?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel series" }));
    await waitFor(() => expect(svc.cancelPractice).toHaveBeenCalledWith({ tag: "client" }, "p-1", true));
  });

  it("keepItClosesTheConfirmationAndCancelsNothing", async () => {
    svc.loadPractice.mockResolvedValue(series());
    await open("/calendar/practice/p-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancel this practice" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(svc.cancelPractice).not.toHaveBeenCalled();
  });

  it("aCancelledPracticeOffersNoCancel", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), { id: "p-3", cancelled: true }));
    await open("/calendar/practice/p-3");
    expect(screen.queryByRole("button", { name: "Cancel this practice" })).not.toBeInTheDocument();
  });

  it("aPracticeThatWontLoadSaysSo", async () => {
    svc.loadPractice.mockRejectedValue(new Error("No rows"));
    const router = createMemoryRouter([{ path: "/calendar/practice/:id", element: <PracticeEditor clubId="c-1" /> }], { initialEntries: ["/calendar/practice/p-9"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load this practice. No rows")).toBeInTheDocument();
  });
});

describe("leaving", () => {
  it("editorGuardsUnsaved", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    expect(guard).toHaveBeenLastCalledWith(false);
    fireEvent.change(field("Place"), { target: { value: "Boathouse" } });
    expect(guard).toHaveBeenLastCalledWith(true);
    fireEvent.change(field("Place"), { target: { value: "" } });
    expect(guard).toHaveBeenLastCalledWith(false);
  });

  it("savingDoesNotAskToLeave", async () => {
    const confirm = vi.spyOn(window, "confirm");
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("Place"), { target: { value: "Boathouse" } });
    save();
    await waitFor(() => expect(guard).toHaveBeenLastCalledWith(false));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("leavingWithChangesAsksFirst", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.change(field("Place"), { target: { value: "Boathouse" } });
    fireEvent.click(screen.getByRole("link", { name: "Back to the Calendar" }));
    expect(confirm).toHaveBeenCalledWith("Leave without saving?");
    expect(router.state.location.pathname).toBe("/calendar/practice/new");
    confirm.mockRestore();
  });
});

describe("the shell", () => {
  it("opensTheEditorsAtTheAddressesTheCalendarLinksTo", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water" }));
    for (const [path, heading] of [
      ["/calendar/practice/new?day=2026-12-14&kind=mixed", "New mixed session"],
      ["/calendar/practice/p-1", "Edit practice"],
    ]) {
      const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }], { initialEntries: [path] });
      const view = render(<RouterProvider router={router} />);
      await screen.findByLabelText("Starts");
      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
      view.unmount();
    }
  });

  it("onAWideWindowTheEditorOpensBesideTheMonth", async () => {
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/new?day=2026-12-14"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(await screen.findByText("December 2026")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "New practice" })).toBeInTheDocument();
    expect(field("Date").value).toBe("2026-12-14");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/calendar/2026-12-14"));
    await waitFor(() => expect(screen.queryByLabelText("Starts")).not.toBeInTheDocument());
    expect(screen.getByText("December 2026")).toBeInTheDocument();
  });

  it("onANarrowWindowTheEditorIsAPageOfItsOwn", async () => {
    wide = false;
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/new?day=2026-12-14"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(screen.queryByText("December 2026")).not.toBeInTheDocument();
  });

  it("anotherPracticeNeverShowsOverThePreviousOne", async () => {
    svc.loadPractice.mockImplementation(async (_c: unknown, pid: string) => practice(at(2026, 12, 14, 18), { id: pid, title: pid === "a" ? "Alpha" : "Beta" }));
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }], { initialEntries: ["/calendar/practice/a"] });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(field("What").value).toBe("Alpha"));
    await router.navigate("/calendar/practice/b");
    await waitFor(() => expect(field("What").value).toBe("Beta"));
  });

  it("afterAPlanFailureOnlyThePlanCanBeChanged", async () => {
    svc.savePracticeWithPlan.mockRejectedValue(new PlanNotSavedError("p-77", "x"));
    await open("/calendar/practice/new?day=2026-12-14&kind=weights");
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    fireEvent.click(screen.getByRole("button", { name: "Core" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    save();
    await screen.findByRole("button", { name: "Retry" });
    expect(field("What")).toBeDisabled();
    expect(field("Starts")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Whole club" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add exercise" })).toBeEnabled();
  });

  it("anEditLinkFromTheCalendarCarriesThePracticesDay", async () => {
    const { links } = await import("./calendarLinks");
    expect(links.editPractice("p-1", at(2027, 3, 9, 18))).toBe("/calendar/practice/p-1?day=2027-03-09");
    expect(links.editPractice("p-1")).toBe("/calendar/practice/p-1");
    svc.loadPractice.mockResolvedValue(practice(at(2027, 3, 9, 18), { id: "p-1" }));
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: [links.editPractice("p-1", at(2027, 3, 9, 18))] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(await screen.findByText("March 2027")).toBeInTheDocument();
  });

  it("aPracticeOpenedDirectlySwitchesTheMonthToItsOwn", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2027, 3, 9, 18), { id: "p-1" }));
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/p-1"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(await screen.findByText("March 2027")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?day=2027-03-09");
  });
});

describe("who is notified", () => {
  async function openIn(version: "old" | "new", path = "/calendar/practice/new?day=2026-12-15") {
    localStorage.setItem("rp.coach.version", version);
    const router = createMemoryRouter(
      [{ path: "/calendar/practice/new", element: <PracticeEditor clubId="c-1" /> },
        { path: "/calendar/practice/:id", element: <PracticeEditor clubId="c-1" /> },
        { path: "/calendar/:day", element: <Where /> }],
      { initialEntries: [path] },
    );
    render(<VersionProvider><RouterProvider router={router} /></VersionProvider>);
    await screen.findByLabelText("Starts");
  }
  const summary = () => document.querySelector(".pe-save-area > .notify-summary") as HTMLElement;
  const series = () => practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water", place: "Boathouse", series: true, squadIds: ["s-2"] });
  async function openSeries() {
    svc.loadPractice.mockResolvedValue(series());
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    await openIn("new", "/calendar/practice/p-1");
  }

  it("onlyTheNewVersionMarksTheEditorForTheDenseCalendarLook", async () => {
    await openIn("new");
    expect(document.querySelector(".pe-page")).toHaveClass("cal-sub-page");
    cleanup();
    await openIn("old");
    expect(document.querySelector(".pe-page")).not.toHaveClass("cal-sub-page");
  });

  it("oldVersionShowsNoSummary", async () => {
    await openIn("old");
    expect(document.querySelector(".notify-summary")).toBeNull();
    expect(document.querySelector(".pe-save-area")).toBeNull();
  });

  it("newVersionPutsTheSummaryDirectlyAboveSaveAndFollowsTheReminder", async () => {
    await openIn("new");
    expect(summary()).toHaveTextContent("Notifies 4 rowers (whole club) · Tue 15 Dec 06:30");
    expect(summary().nextElementSibling).toBe(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Remind rowers" }));
    expect(summary()).toHaveTextContent("No one is notified");
  });

  it("newVersionCountsTheSeries", async () => {
    await openIn("new");
    fireEvent.click(screen.getByRole("checkbox", { name: "Every week" }));
    fireEvent.change(field("Until"), { target: { value: "2027-03-30" } });
    expect(summary()).toHaveTextContent("every Tuesday until 30 Mar (16 practices)");
  });

  it("savingASeriesGivesEachChoiceItsOwnCount", async () => {
    await openSeries();
    save();
    const dialog = screen.getByRole("dialog", { name: "Save the change for" });
    expect(within(dialog).getByRole("button", { name: "This practice only" })).toHaveAccessibleDescription("Changes 1 practice · notifies 1 rower");
    expect(within(dialog).getByRole("button", { name: "This and the rest of the series" })).toHaveAccessibleDescription("Changes 7 practices · notifies 1 rower");
  });

  it("savingASeriesWithTheReminderOffSaysNoOneIsNotified", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remind rowers" }));
    save();
    const dialog = screen.getByRole("dialog", { name: "Save the change for" });
    expect(within(dialog).getByRole("button", { name: "This practice only" })).toHaveAccessibleDescription("Changes 1 practice · no one is notified");
    expect(within(dialog).getByRole("button", { name: "This and the rest of the series" })).toHaveAccessibleDescription("Changes 7 practices · no one is notified");
  });

  it("cancellingNamesHowManyPracticesAndRowers", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("button", { name: "Cancel this practice" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel practice" })).toHaveAccessibleDescription("Cancels 1 practice · notifies 1 rower");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the whole series" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel series" })).toHaveAccessibleDescription("Cancels 7 practices · notifies 1 rower");
  });

  it("cancellingAlwaysNotifiesWhateverTheReminderSays", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remind rowers" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel this practice" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel practice" })).toHaveAccessibleDescription("Cancels 1 practice · notifies 1 rower");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the whole series" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel series" })).toHaveAccessibleDescription("Cancels 7 practices · notifies 1 rower");
  });

  it("anEmptyClubSaysNoOneIsNotified", async () => {
    svc.loadMembers.mockResolvedValue([]);
    await openIn("new");
    expect(summary()).toHaveTextContent("No one is notified");
  });

  it("oldVersionDialogsHaveNoCounts", async () => {
    svc.loadPractice.mockResolvedValue(series());
    await openIn("old", "/calendar/practice/p-1");
    save();
    expect(document.querySelector(".notify-summary")).toBeNull();
  });
});
