import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice, water } from "../rules/testFixtures";
import { CoachShell } from "../shell/CoachShell";
import { PracticeEditor } from "./PracticeEditor";

vi.mock("../shell/useWide", () => ({ useWide: () => true }));
/** 1200 px is where an editor sits beside the week. */
const withWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean, samePage?: boolean | readonly string[]) => { guard(dirty); actual.useUnsavedGuard(dirty, samePage); } };
});

const svc = vi.hoisted(() => ({
  loadSquads: vi.fn(), loadMembers: vi.fn(), loadPractice: vi.fn(), lastInSeries: vi.fn(),
  savePracticeWithPlan: vi.fn(), saveOuting: vi.fn(), saveOutingSeries: vi.fn(), watersOf: vi.fn(), setPracticePlan: vi.fn(), cancelPractice: vi.fn(), loadMonth: vi.fn(), loadNextWeek: vi.fn(),
}));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc, loadRowers: svc.loadMembers }));
const plan = vi.hoisted(() => ({ planningReady: vi.fn(), repeatSession: vi.fn() }));
vi.mock("./plan/planService", () => plan);
import { PlanNotSavedError } from "./calendarService";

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
const save = () => fireEvent.click(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ }));

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  guard.mockReset();
  plan.planningReady.mockReset().mockResolvedValue(false);
  plan.repeatSession.mockReset().mockResolvedValue(3);
  svc.loadSquads.mockResolvedValue(squads);
  svc.loadMembers.mockResolvedValue(members);
  svc.lastInSeries.mockResolvedValue(null);
  svc.savePracticeWithPlan.mockResolvedValue("p-new");
  svc.saveOuting.mockResolvedValue("p-new");
  svc.watersOf.mockResolvedValue([]);
  withWidth(1400);
  svc.loadMonth.mockResolvedValue({
    weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
    events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
  });
  svc.loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
});

describe("a new session", () => {
  it("newPracticeDefaults", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    expect(screen.getByRole("heading", { level: 1, name: "New session" })).toBeInTheDocument();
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
    expect(screen.getByText("For 4 rowers. It goes in their week. Changing or cancelling it alerts them.")).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ })).toBeDisabled();
  });

  it("squadsCountTheirOwnRowersAndWholeClubClearsThem", async () => {
    await open("/calendar/practice/new?day=2026-12-14");
    fireEvent.click(await screen.findByRole("button", { name: "Senior men" }));
    expect(screen.getByText(/^For 2 rowers\. It goes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novice women" }));
    expect(screen.getByText(/^For 3 rowers\. It goes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Whole club" }));
    expect(screen.getByText(/^For 4 rowers\. It goes/)).toBeInTheDocument();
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
    expect(await screen.findByText("Couldn’t save the session. Pick at least one day.")).toBeInTheDocument();
    expect(field("Place").value).toBe("Boathouse");
  });
});

describe("a weights or mixed gym session", () => {
  it("newWeightsStartsWithItsTitleAndNeedsAnExercise", async () => {
    await open("/calendar/practice/new?day=2026-12-14&kind=weights");
    expect(screen.getByRole("heading", { level: 1, name: "New gym session" })).toBeInTheDocument();
    expect(field("What").value).toBe("Weights");
    expect(screen.getByText("Add at least one exercise.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ })).toBeDisabled();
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
    expect(await screen.findByText("The session is saved but its plan isn’t. Try again.")).toBeInTheDocument();
    expect(screen.getByText("plan column missing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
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
    await screen.findByRole("button", { name: "Try again" });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("second")).toBeInTheDocument();
    expect(screen.getByText("The session is saved but its plan isn’t. Try again.")).toBeInTheDocument();
  });
});

describe("a gym session’s Weights and Circuits", () => {
  const kind = (name: string) => screen.getByRole("radio", { name });

  it("theChoiceChangesThePlanAndAnUntouchedTitle", async () => {
    await open("/calendar/practice/new?day=2026-12-14&kind=weights");
    expect(kind("Weights")).toBeChecked();
    fireEvent.click(kind("Circuits"));
    expect(field("What").value).toBe("Circuits");
    expect(screen.getByRole("button", { name: "Add erg piece" })).toBeInTheDocument();
    fireEvent.change(field("What"), { target: { value: "Core night" } });
    fireEvent.click(kind("Weights"));
    expect(field("What").value).toBe("Core night");
    expect(screen.queryByRole("button", { name: "Add erg piece" })).not.toBeInTheDocument();
  });

  it("aPlanWithErgPiecesStaysCircuitsUntilTheyAreOut", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), {
      id: "p-1", title: "Circuits", kind: "mixed", plan: [{ type: "erg", measure: "distance", value: 500, rate: null, note: null }],
    }));
    await open("/calendar/practice/p-1");
    expect(kind("Weights")).toBeDisabled();
    expect(screen.getByText("Take the erg pieces out of the plan to make it Weights.")).toBeInTheDocument();
  });
});

describe("an outing", () => {
  const outing = (o = {}) => practice(at(2026, 12, 14, 18), { id: "p-1", title: "Steady", activity: "water", ...o });
  const boats = (o = {}) => water(at(2026, 12, 14, 18), { practiceId: "p-1", title: "Steady", meetAt: "Boat bay", plan: "3 × 2km", ...o });
  const heading = () => screen.getByRole("heading", { level: 1 });

  it("aNewOneHasWhereToMeetAndThePlanAndRepeats", async () => {
    await open("/calendar/practice/new?day=2026-12-14&kind=outing");
    expect(heading()).toHaveTextContent("New outing");
    expect(screen.queryByRole("button", { name: "Erg" })).not.toBeInTheDocument();
    fireEvent.change(field("What"), { target: { value: "Steady" } });
    fireEvent.change(field("Meet at"), { target: { value: "Boat bay, 06:15" } });
    fireEvent.change(field("The plan"), { target: { value: "3 × 2km" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Every week" }));
    fireEvent.click(screen.getByRole("button", { name: "Senior men" }));
    save();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    const [, id, rest, draft, extra] = svc.saveOuting.mock.calls[0];
    expect([id, rest]).toEqual([null, false]);
    expect(draft).toMatchObject({ title: "Steady", squadIds: ["s-1"], repeatUntil: at(2027, 2, 8) });
    expect(extra).toEqual({ meetAt: "Boat bay, 06:15", plan: "3 × 2km" });
    expect(svc.savePracticeWithPlan).not.toHaveBeenCalled();
  });

  it("addingANewOneClosesTheFormAndGoesBackToTheWeek", async () => {
    const router = await open("/calendar/practice/new?day=2026-12-14&kind=outing");
    save();
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/calendar/2026-12-14"));
  });

  it("editingOneOpensWithItsMeetingPlaceAndPlan", async () => {
    svc.loadPractice.mockResolvedValue(outing());
    svc.watersOf.mockResolvedValue([boats()]);
    await open("/calendar/practice/p-1");
    expect(heading()).toHaveTextContent("Edit outing");
    expect(field("Meet at").value).toBe("Boat bay");
    fireEvent.change(field("The plan"), { target: { value: "4 × 1km" } });
    save();
    await waitFor(() => expect(svc.saveOuting).toHaveBeenCalled());
    expect(svc.saveOuting.mock.calls[0][1]).toBe("p-1");
    expect(svc.saveOuting.mock.calls[0][4]).toEqual({ meetAt: "Boat bay", plan: "4 × 1km" });
  });

  it("movingTheRestOfASeriesLeavesEachWeeksPlanAlone", async () => {
    svc.loadPractice.mockResolvedValue(outing({ series: true, seriesId: "s" }));
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    svc.watersOf.mockResolvedValue([boats()]);
    await open("/calendar/practice/p-1");
    fireEvent.change(field("Starts"), { target: { value: "17:00" } });
    save();
    expect(screen.getByText("Each session in the series keeps its own day.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "This and the rest of the series" }));
    await waitFor(() => expect(svc.savePracticeWithPlan).toHaveBeenCalled());
    expect(svc.saveOuting).not.toHaveBeenCalled();
  });

  it("aNewPlanForTheRestSaysItReplacesTheirsAndWritesOnlyThat", async () => {
    svc.loadPractice.mockResolvedValue(outing({ seriesId: "s" }));
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    svc.watersOf.mockResolvedValue([boats()]);
    await open("/calendar/practice/p-1");
    fireEvent.change(field("The plan"), { target: { value: "4 × 1km" } });
    save();
    expect(screen.getByText("Each one keeps its own day. The rest of the series gets this plan in place of its own.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "This and the rest of the series" }));
    await waitFor(() => expect(svc.saveOutingSeries).toHaveBeenCalled());
    expect(svc.saveOutingSeries.mock.calls[0][4]).toEqual({ plan: "4 × 1km" });
    expect(svc.saveOuting).not.toHaveBeenCalled();
  });

  it("renamingAnOutingWithNoBoatsYetKeepsItAnOuting", async () => {
    svc.loadPractice.mockResolvedValue(outing({ title: "Water" }));
    await open("/calendar/practice/p-1");
    fireEvent.change(field("What"), { target: { value: "Sunday row" } });
    save();
    await waitFor(() => expect(svc.saveOuting).toHaveBeenCalled());
    expect(svc.savePracticeWithPlan).not.toHaveBeenCalled();
  });

  it("anOrdinarySessionWhoseBoatsHaveTheirOwnNameEditsAsBefore", async () => {
    svc.loadPractice.mockResolvedValue(outing({ title: "Water" }));
    svc.watersOf.mockResolvedValue([boats({ title: "3 × 2km at rate 28" })]);
    await open("/calendar/practice/p-1");
    expect(heading()).toHaveTextContent("Edit session");
    expect(screen.queryByLabelText("Meet at")).not.toBeInTheDocument();
  });

  it("cancellingSaysItsBoatsGoToo", async () => {
    svc.loadPractice.mockResolvedValue(outing());
    svc.watersOf.mockResolvedValue([boats()]);
    await open("/calendar/practice/p-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    expect(screen.getByText(/The boats planned for it go too\. Saved boats stay\./)).toBeInTheDocument();
  });
});

describe("an existing session", () => {
  const series = () => practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water", place: "Boathouse", series: true, squadIds: ["s-2"] });

  it("opensFilledInWithTheSeriesUntil", async () => {
    svc.loadPractice.mockResolvedValue(series());
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    await open("/calendar/practice/p-1");
    expect(screen.getByRole("heading", { level: 1, name: "Edit session" })).toBeInTheDocument();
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
      "This session only", "This and the rest of the series", "Cancel",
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
    fireEvent.click(screen.getByRole("button", { name: "This session only" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this session?" });
    expect(within(dialog).getByText("It comes off the calendar. Everyone it’s for is notified.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel session" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(svc.cancelPractice).not.toHaveBeenCalled();
  });

  it("aCancelledPracticeOffersNoCancel", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), { id: "p-3", cancelled: true }));
    await open("/calendar/practice/p-3");
    expect(screen.queryByRole("button", { name: "Cancel session" })).not.toBeInTheDocument();
  });

  it("aPracticeThatWontLoadSaysSo", async () => {
    svc.loadPractice.mockRejectedValue(new Error("No rows"));
    const router = createMemoryRouter([{ path: "/calendar/practice/:id", element: <PracticeEditor clubId="c-1" /> }], { initialEntries: ["/calendar/practice/p-9"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load this session. No rows")).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("link", { name: "Close" }));
    expect(confirm).toHaveBeenCalledWith("Leave without saving?");
    expect(router.state.location.pathname).toBe("/calendar/practice/new");
    confirm.mockRestore();
  });
});

describe("the shell", () => {
  it("opensTheEditorsAtTheAddressesTheCalendarLinksTo", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water" }));
    for (const [path, heading] of [
      ["/calendar/practice/new?day=2026-12-14&kind=mixed", "New gym session"],
      ["/calendar/practice/p-1", "Edit session"],
    ]) {
      const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }], { initialEntries: [path] });
      const view = render(<RouterProvider router={router} />);
      await screen.findByLabelText("Starts");
      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
      view.unmount();
    }
  });

  it("onAWideWindowTheEditorOpensBesideTheWeek", async () => {
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/new?day=2026-12-14"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(await screen.findByText("/ 14–20 Dec")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "New session" })).toBeInTheDocument();
    expect(field("Date").value).toBe("2026-12-14");
    fireEvent.click(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/calendar/2026-12-14"));
    await waitFor(() => expect(screen.queryByLabelText("Starts")).not.toBeInTheDocument());
    expect(screen.getByText("/ 14–20 Dec")).toBeInTheDocument();
  });

  async function shell(path: string) {
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return router;
  }
  const day = (d: string) => document.querySelector<HTMLElement>(`[data-drop-day="${d}"]`)!;

  it("theWeekStaysPutWhileAnOutingIsAddedAndTheFormGoesOnceItIs", async () => {
    const router = await shell("/calendar/2026-12-14");
    await waitFor(() => expect(document.querySelectorAll(".wb-day")).toHaveLength(7));
    const column = day("2026-12-15");
    const reads = svc.loadMonth.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Add to Tue 15 Dec" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Outing/ }));
    await screen.findByLabelText("Starts");
    // The same columns, not read again, with the outing dashed on its day.
    expect(day("2026-12-15")).toBe(column);
    expect(svc.loadMonth.mock.calls.length).toBe(reads);
    await waitFor(() => expect(column.querySelector("[data-draft]")).toHaveTextContent("06:30NewOuting"));
    expect(document.querySelector(".fp-head")).toHaveTextContent("New outingTue 15 Dec");
    // One blue button: the form's.
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Add to / })).toBeNull();
    // Another date moves it there.
    fireEvent.change(field("Date"), { target: { value: "2026-12-18" } });
    await waitFor(() => expect(day("2026-12-18").querySelector("[data-draft]")).not.toBeNull());
    expect(column.querySelector("[data-draft]")).toBeNull();
    expect(document.querySelector(".fp-head")).toHaveTextContent("Fri 18 Dec");
    fireEvent.click(screen.getByRole("button", { name: "Add outing" }));
    await waitFor(() => expect(screen.queryByLabelText("Starts")).toBeNull());
    expect(router.state.location.pathname).toBe("/calendar/2026-12-18");
    expect(document.querySelector("[data-draft]")).toBeNull();
    await waitFor(() => expect(svc.loadMonth.mock.calls.length).toBe(reads + 1));
  });

  it("inTheMonthTheFormOpensBesideItAndAnotherWeekCanBeLookedAt", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = await shell("/calendar/2026-12-15?view=month");
    fireEvent.click(await screen.findByRole("button", { name: "Add to Tue 15 Dec" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Outing/ }));
    await screen.findByLabelText("Starts");
    fireEvent.change(field("What"), { target: { value: "Long row" } });
    const open = () => screen.getByRole("group", { name: "Open week" });
    await waitFor(() => expect(open()).toHaveTextContent("Long row"));
    fireEvent.click(screen.getByRole("button", { name: "Wed 23 Dec" }));
    await waitFor(() => expect(within(open()).getByRole("button", { name: "Wed 23 Dec" })).toBeInTheDocument());
    expect(field("What").value).toBe("Long row");
    expect(confirm).not.toHaveBeenCalled();
    // A new date in the form brings its week back.
    fireEvent.change(field("Date"), { target: { value: "2026-12-08" } });
    await waitFor(() => expect(open()).toHaveTextContent("Long row"));
    save();
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/calendar/2026-12-08?view=month"));
    confirm.mockRestore();
  });

  it("onANarrowWindowTheEditorIsAPageOfItsOwn", async () => {
    withWidth(1100);
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/new?day=2026-12-14"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(screen.queryByText("/ 14–20 Dec")).not.toBeInTheDocument();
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
    await screen.findByRole("button", { name: "Try again" });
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
    expect(await screen.findByText("/ 8–14 Mar")).toBeInTheDocument();
  });

  it("aPracticeOpenedDirectlySwitchesTheCalendarToItsOwnWeek", async () => {
    svc.loadPractice.mockResolvedValue(practice(at(2027, 3, 9, 18), { id: "p-1" }));
    const router = createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubId="c-1" /> }],
      { initialEntries: ["/calendar/practice/p-1"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
    expect(await screen.findByText("/ 8–14 Mar")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?day=2027-03-09");
  });
});

describe("who is notified", () => {
  async function openIn(path = "/calendar/practice/new?day=2026-12-15") {
    const router = createMemoryRouter(
      [{ path: "/calendar/practice/new", element: <PracticeEditor clubId="c-1" /> },
        { path: "/calendar/practice/:id", element: <PracticeEditor clubId="c-1" /> },
        { path: "/calendar/:day", element: <Where /> }],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Starts");
  }
  const summary = () => document.querySelector(".fp-foot > .notify-summary") as HTMLElement;
  const series = () => practice(at(2026, 12, 14, 18), { id: "p-1", title: "Water", place: "Boathouse", series: true, squadIds: ["s-2"] });
  async function openSeries() {
    svc.loadPractice.mockResolvedValue(series());
    svc.lastInSeries.mockResolvedValue(practice(at(2027, 1, 25, 18)));
    await openIn("/calendar/practice/p-1");
  }

  it("newVersionPutsTheSummaryDirectlyAboveTheButtonsAndSaysWhoItIsFor", async () => {
    await openIn();
    expect(summary()).toHaveTextContent("For 4 rowers (whole club) · Tue 15 Dec 06:30");
    expect(summary().nextElementSibling).toContainElement(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ }));
  });

  it("newVersionCountsTheSeries", async () => {
    await openIn();
    fireEvent.click(screen.getByRole("checkbox", { name: "Every week" }));
    fireEvent.change(field("Until"), { target: { value: "2027-03-30" } });
    expect(summary()).toHaveTextContent("every Tuesday until 30 Mar (16 sessions)");
  });

  it("savingASeriesGivesEachChoiceItsOwnCount", async () => {
    await openSeries();
    save();
    const dialog = screen.getByRole("dialog", { name: "Save the change for" });
    expect(within(dialog).getByRole("button", { name: "This session only" })).toHaveAccessibleDescription("Changes 1 session · notifies 1 rower");
    expect(within(dialog).getByRole("button", { name: "This and the rest of the series" })).toHaveAccessibleDescription("Changes 7 sessions · notifies 1 rower");
  });

  it("savingASeriesWithTheReminderOffSaysNoOneIsNotified", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remind rowers" }));
    save();
    const dialog = screen.getByRole("dialog", { name: "Save the change for" });
    expect(within(dialog).getByRole("button", { name: "This session only" })).toHaveAccessibleDescription("Changes 1 session · no one is notified");
    expect(within(dialog).getByRole("button", { name: "This and the rest of the series" })).toHaveAccessibleDescription("Changes 7 sessions · no one is notified");
  });

  it("cancellingNamesHowManyPracticesAndRowers", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel session" })).toHaveAccessibleDescription("Cancels 1 session · notifies 1 rower");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the whole series" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel series" })).toHaveAccessibleDescription("Cancels 7 sessions · notifies 1 rower");
  });

  it("cancellingAlwaysNotifiesWhateverTheReminderSays", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remind rowers" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel session" })).toHaveAccessibleDescription("Cancels 1 session · notifies 1 rower");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep it" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the whole series" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel series" })).toHaveAccessibleDescription("Cancels 7 sessions · notifies 1 rower");
  });

  it("anEmptyClubSaysNoOneIsNotified", async () => {
    svc.loadMembers.mockResolvedValue([]);
    await openIn();
    expect(summary()).toHaveTextContent("No one is notified");
  });
});

describe("every week, on a session already made (decision 133)", () => {
  const openOne = async (o: Parameters<typeof practice>[1] = {}) => {
    plan.planningReady.mockResolvedValue(true);
    svc.loadPractice.mockResolvedValue(practice(at(2026, 12, 14, 6, 30), { id: "p-1", title: "Steady", ...o }));
    await open("/calendar/practice/p-1");
  };
  const every = () => screen.findByRole("checkbox", { name: "Every week" });

  it("makesTheWeeksWithoutSavingTheSessionAgain", async () => {
    await openOne();
    fireEvent.click(await every());
    fireEvent.change(field("Until"), { target: { value: "2027-01-04" } });
    expect(screen.getByText("The weeks after it get the same plan. Boats and answers aren’t copied.")).toBeInTheDocument();
    save();
    await waitFor(() => expect(plan.repeatSession).toHaveBeenCalledWith(expect.anything(), "p-1", at(2027, 1, 4)));
    expect(svc.savePracticeWithPlan).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId("where")).not.toHaveTextContent("/calendar/practice/p-1"));
  });

  it("savesTheOtherChangesFirstAndOnlyRetriesTheWeeks", async () => {
    plan.repeatSession.mockRejectedValueOnce(new Error("Try later."));
    await openOne();
    fireEvent.click(await every());
    fireEvent.change(field("What"), { target: { value: "Long steady" } });
    save();
    expect(await screen.findByText("The session is saved, but the weeks after it weren’t made. Try later.")).toBeInTheDocument();
    expect(svc.savePracticeWithPlan).toHaveBeenCalledTimes(1);
    save();
    await waitFor(() => expect(plan.repeatSession).toHaveBeenCalledTimes(2));
    expect(svc.savePracticeWithPlan).toHaveBeenCalledTimes(1);
  });

  it("needsAWeekToMake", async () => {
    await openOne();
    fireEvent.click(await every());
    fireEvent.change(field("Until"), { target: { value: "2026-12-15" } });
    expect(screen.getByText("Repeat until a day at least a week after this session.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^(Add (outing|session|gym session)|Save changes)$/ })).toBeDisabled();
  });

  it("isNotOfferedForAnErgSessionOrBeforeTheDatabaseHasIt", async () => {
    await openOne({ activity: "erg" });
    await waitFor(() => expect(plan.planningReady).toHaveBeenCalled());
    expect(screen.queryByRole("checkbox", { name: "Every week" })).toBeNull();
  });

  it("aNewDaySaysRowersAreAskedAgain", async () => {
    await openOne();
    await every();
    fireEvent.change(field("Date"), { target: { value: "2026-12-15" } });
    expect(screen.getByText("Rowers are asked again for the new day. Their answers so far are cleared.")).toBeInTheDocument();
  });
});
