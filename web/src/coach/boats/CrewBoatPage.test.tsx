import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prediction } from "../../paceEngine";
import type { RosterData } from "../predictions/rosterData";
import type { PredictionRunner } from "../predictions/usePredictions";
import { at, water } from "../rules/testFixtures";
import { boat, member, savedBoat } from "./boatFixtures";
import { CrewBoatPage } from "./CrewBoatPage";
import type { CrewBoatPageProps } from "./CrewBoatPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  addSavedBoat: vi.fn(), invitedTo: vi.fn(), savedBoats: vi.fn(),
  sessionById: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn(), savedBoatById: vi.fn(),
  saveSessionBoat: vi.fn(), saveSavedBoat: vi.fn(), deleteSessionBoat: vi.fn(), deleteSavedBoat: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const roster = vi.hoisted(() => ({ loadRosterData: vi.fn() }));
vi.mock("../predictions/rosterData", async (importActual) => ({ ...(await importActual<typeof import("../predictions/rosterData")>()), ...roster }));
const shell = vi.hoisted(() => ({ wide: true }));
vi.mock("../shell/useWide", () => ({ useWide: () => shell.wide }));

const names = ["Ann", "Ben", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon"];
const sides = ["stroke", "bow", "both", "stroke", "bow", "stroke", "bow", "both", "cox", "stroke"] as const;
const members = names.map((n, i) => ({ ...member(`m${i}`, n), side: sides[i] }));
const session = water(at(2026, 12, 14, 7), { id: "ws-1", practiceId: "pr-1" });
const prediction = (seconds: number) => ({ confidenceScore: "High", predictedTotalTimeSeconds: seconds }) as Prediction;
// A runner that never changes: predictions for Ann (7:01) and Ben (6:58) on the session's day.
const runner: PredictionRunner = async () =>
  new Map([["m0", new Map([["2026-12-14", prediction(421)]])], ["m1", new Map([["2026-12-14", prediction(418)]])]]);
const rosterData = (): RosterData => ({
  profiles: members.map((m, i) => ({
    id: m.id, display_name: m.displayName, avatar_path: null, category: i < 4 ? "novice" : "senior", gender: null, is_private: null,
    is_coach: null, weekly_target_m: 0, created_at: "2026-01-01",
  })),
  squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [],
});

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
async function open(props: Partial<CrewBoatPageProps> = {}) {
  const router = createMemoryRouter(
    [
      { path: "/boats/crew", element: <><CrewBoatPage clubId="c-1" runner={runner} mode={{ kind: "session", sessionId: "ws-1", boatId: null }} {...props} /><Where /></> },
      { path: "/boats/session/:id", element: <Where /> },
      { path: "/boats/session/:id/boat/:boat", element: <Where /> },
      { path: "/boats", element: <Where /> },
    ],
    { initialEntries: ["/boats/crew"] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Boat name");
  return router;
}
const seat = (re: RegExp) => screen.getByRole("button", { name: re });
const picker = () => screen.getByRole("heading", { name: /^Choose for|^Choose a rower/ }).closest(".cb-picker") as HTMLElement;
const row = (name: string) => within(picker()).getByRole("button", { name: new RegExp(`^${name}`) });

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal), ...Object.values(roster)]) f.mockReset();
  shell.wide = true;
  cal.loadMembers.mockResolvedValue(members);
  roster.loadRosterData.mockResolvedValue(rosterData());
  svc.sessionById.mockResolvedValue(session);
  svc.boatsOfSessions.mockResolvedValue([]);
  svc.availabilityOf.mockResolvedValue({ available: new Set(members.map((m) => m.id)), cant: new Map() });
  svc.invitedTo.mockResolvedValue(new Set(members.map((m) => m.id)));
  svc.savedBoats.mockResolvedValue([]);
  svc.addSavedBoat.mockResolvedValue("b-used");
  svc.saveSessionBoat.mockResolvedValue("b-new");
  svc.saveSavedBoat.mockResolvedValue("s-new");
  svc.deleteSessionBoat.mockResolvedValue(undefined);
  svc.deleteSavedBoat.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("the picker", () => {
  it("pickerAlwaysOpenOnWide", async () => {
    // A full boat has no seat chosen: on a wide window the picker is still there.
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    expect(screen.getByRole("heading", { name: "Choose a rower" })).toBeInTheDocument();
    expect(screen.getByText("Click a seat to choose who sits there.")).toBeInTheDocument();
  });

  it("pickerOnlyOnceASeatIsChosenWhenNarrow", async () => {
    shell.wide = false;
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    expect(screen.queryByRole("heading", { name: /^Choose/ })).not.toBeInTheDocument();
    fireEvent.click(seat(/^Seat 2/));
    expect(screen.getByRole("heading", { name: "Choose for seat 2 · stroke side" })).toBeInTheDocument();
  });

  it("newBoatStartsOnTheFirstEmptySeatNamedWithItsSide", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Choose for bow seat · bow side" })).toBeInTheDocument();
    expect(screen.getByText("Available Mon 07:00")).toBeInTheDocument();
  });

  it("tapSeatThenRower", async () => {
    await open();
    fireEvent.click(seat(/^Seat 3/));
    expect(screen.getByRole("heading", { name: "Choose for seat 3 · bow side" })).toBeInTheDocument();
    fireEvent.click(row("Eve"));
    expect(seat(/^Seat 3/)).toHaveAccessibleName(/Eve/);
    // The next empty seat is chosen.
    expect(screen.getByRole("heading", { name: "Choose for bow seat · bow side" })).toBeInTheDocument();
    fireEvent.click(row("Ann"));
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/Ann/);
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/2k 7:01/);
  });

  it("aRowerAlreadyInTheBoatMovesSeatsWhenChosenAgain", async () => {
    await open();
    fireEvent.click(row("Ann"));
    fireEvent.click(seat(/^Seat 3/));
    fireEvent.click(row("Ann"));
    expect(seat(/^Seat 3/)).toHaveAccessibleName(/Ann/);
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/empty/);
  });

  it("emptyThisSeat", async () => {
    await open();
    fireEvent.click(row("Ann"));
    fireEvent.click(seat(/^Bow seat/));
    fireEvent.click(screen.getByRole("button", { name: "Empty this seat" }));
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/empty/);
  });

  it("rowsShowCategorySideAndPredictedTwoK", async () => {
    await open();
    expect(row("Ann")).toHaveTextContent("Novice · Stroke side · 2k pred. 7:01");
    expect(row("Eve")).toHaveTextContent("Senior · Bow side");
    expect(row("Ivy")).toHaveTextContent("Cox");
  });

  it("everyoneInvitedIsListedAndOnlyTheUnansweredAndAvailableCanBeSeated", async () => {
    svc.invitedTo.mockResolvedValue(new Set(["m0", "m1", "m2", "m5", "m6"]));
    svc.availabilityOf.mockResolvedValue({ available: new Set(["m0", "m1"]), cant: new Map([["m5", "Away"]]) });
    await open();
    const group = (name: string) => within(picker()).getByRole("region", { name });
    expect(within(group("Available · 2")).getAllByRole("button")).toHaveLength(2);
    expect(within(group("No answer · 2")).getAllByRole("button")).toHaveLength(2);
    expect(within(picker()).queryByText("Jon")).not.toBeInTheDocument();
    const cant = within(picker()).getByText("Can’t · 1").closest("details")!;
    expect(cant).not.toHaveAttribute("open");
    expect(within(cant).getByText("Fay").closest("button")).toBeDisabled();
    expect(cant).toHaveTextContent("Can’t make it · “Away”");
    fireEvent.click(screen.getByLabelText("Hide can’t"));
    expect(within(picker()).queryByText("Can’t · 1")).not.toBeInTheDocument();
    // Seated without an answer: ? on the seat.
    fireEvent.click(row("Cat"));
    expect(screen.getByRole("button", { name: /Cat, hasn’t answered/ })).toBeInTheDocument();
    expect(screen.getByText("? hasn’t answered yet")).toBeInTheDocument();
  });

  it("sortsByName", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "name" } });
    expect(within(screen.getByRole("region", { name: "Available · 10" })).getAllByRole("button").map((b) => b.querySelector(".cb-candidate-name")?.textContent)).toEqual(names);
  });

  it("aFreshEightIsElevenClicksFromTheCrewingPage", async () => {
    await open();
    // Nine rowers and a cox are free, so it starts as an eight; the next empty seat is chosen each time.
    for (const name of names.slice(0, 9)) fireEvent.click(row(name));
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalledTimes(1));
    expect(svc.saveSessionBoat.mock.calls[0][3].setup.type).toBe("8+");
    expect(svc.saveSessionBoat.mock.calls[0][3].seats).toHaveLength(9);
  });

  it("aRowerInAnotherBoatOfTheSessionIsBlocked", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b2", "ws-1", ["m6"], { name: "W1 four" })]);
    await open();
    expect(row("Gus")).toBeDisabled();
    expect(row("Gus")).toHaveTextContent("In W1 four");
  });

  it("crewWithTheseFromCompare", async () => {
    await open({ withIds: ["m9", "m4"] });
    const first = within(picker()).getAllByRole("button").slice(0, 2).map((b) => b.textContent);
    expect(first[0]).toMatch(/^J.*Jon/);
    expect(first[1]).toMatch(/^E.*Eve/);
  });

  it("aSavedBoatOffersEveryoneWithoutAnAvailabilityCaption", async () => {
    svc.savedBoatById.mockResolvedValue(savedBoat("s1", ["m0"], { name: "Novice four" }));
    await open({ mode: { kind: "saved", id: "s1" } });
    expect(screen.queryByText(/^Available /)).not.toBeInTheDocument();
    expect(screen.queryByText(/haven’t answered/)).not.toBeInTheDocument();
    expect(within(picker()).getAllByRole("button")).toHaveLength(10);
  });
});

describe("swapping seats by dragging", () => {
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function crewed() {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
  }

  it("dragSwapsSeats", async () => {
    await crewed();
    const target = seat(/^Seat 3/);
    document.elementFromPoint = vi.fn(() => target);
    fireEvent.pointerDown(seat(/^Bow seat/), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
    await pause(300);
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 200, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 200, clientY: 20 });
    await waitFor(() => expect(seat(/^Bow seat/)).toHaveAccessibleName(/Cat/));
    expect(seat(/^Seat 3/)).toHaveAccessibleName(/Ann/);
  });

  it("tapAloneDoesNotDrag", async () => {
    await crewed();
    document.elementFromPoint = vi.fn(() => seat(/^Seat 3/));
    fireEvent.pointerDown(seat(/^Bow seat/), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.click(seat(/^Bow seat/));
    await pause(300);
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/Ann/);
    expect(seat(/^Seat 3/)).toHaveAccessibleName(/Cat/);
    expect(seat(/^Bow seat/)).toHaveAttribute("aria-pressed", "true");
  });
});

describe("colour", () => {
  it("anyColourUsesColourInput", async () => {
    await open();
    const input = screen.getByLabelText("Any colour") as HTMLInputElement;
    expect(input.type).toBe("color");
    fireEvent.change(input, { target: { value: "#12ab34" } });
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1 four" } });
    expect(screen.getByLabelText("Custom colour, chosen")).toHaveValue("#12ab34");
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalled());
    expect(svc.saveSessionBoat.mock.calls[0][3].colour).toBe("#12AB34");
  });

  it("aSwatchAndNoColour", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Navy" }));
    expect(screen.getByRole("button", { name: "Navy" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "No colour" }));
    expect(screen.getByRole("button", { name: "No colour" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Navy" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("boat type and rigging", () => {
  it("changingTheTypeEmptiesSeatsItDoesNotHave", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    fireEvent.click(screen.getByRole("button", { name: "2−" }));
    expect(screen.queryByRole("button", { name: /^Seat 3/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2−" })).toHaveAttribute("aria-pressed", "true");
  });

  it("scullsHaveNoRigging", async () => {
    await open();
    expect(screen.getByRole("radiogroup", { name: "Rigging" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "1x" }));
    expect(screen.queryByRole("radiogroup", { name: "Rigging" })).not.toBeInTheDocument();
  });

  it("customRiggingShowsAFlipButtonOnEachOar", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "4−" }));
    expect(screen.queryByRole("button", { name: /oar to/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Custom" }));
    expect(screen.getAllByRole("button", { name: /oar to/ })).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Move bow’s oar to stroke side" }));
    expect(screen.getByRole("button", { name: "Move bow’s oar to bow side" })).toBeInTheDocument();
  });
});

describe("saving", () => {
  it("saveBoatLeavesSavedCrewsAlone", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1 four" } });
    fireEvent.click(screen.getByRole("button", { name: "4−" }));
    fireEvent.click(row("Ann"));
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalledTimes(1));
    const [client, id, sessionId, draft, keep] = svc.saveSessionBoat.mock.calls[0];
    expect(client).toEqual({ tag: "client" });
    expect([id, sessionId, keep]).toEqual([null, "ws-1", "boat"]);
    expect(draft).toEqual({ name: "M1 four", setup: { type: "4-", rigging: "stroke", sides: null }, seats: [{ seat: 1, userId: "m0" }], colour: null });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1"));
  });

  it("saveAsCrewKeepsItAndNeedsAName", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Save as crew" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as crew" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalledTimes(1));
    expect(svc.saveSessionBoat.mock.calls[0][4]).toBe("crew");
  });

  it("aSavedCrewsBoatSaysSoAndCanUpdateIt", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0"], { name: "M1 four", savedBoatId: "s1" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    expect(screen.getByRole("button", { name: "Saved as a crew ✓" })).toBeDisabled();
    fireEvent.click(row("Ben"));
    expect(screen.getByRole("button", { name: "Update saved crew" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat.mock.calls[0][4]).toBe("linked"));
  });

  it("useAddsTheSavedCrewAndOpensItsBoat", async () => {
    svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0", "m1"], { name: "Novice four" }), savedBoat("s2", ["m2"], { name: "In already" })]);
    svc.boatsOfSessions.mockResolvedValue([boat("b2", "ws-1", ["m2"], { savedBoatId: "s2" })]);
    svc.availabilityOf.mockResolvedValue({ available: new Set(["m0"]), cant: new Map([["m1", null]]) });
    await open();
    expect(screen.queryByRole("button", { name: "Use In already" })).not.toBeInTheDocument();
    expect(screen.getByText("Ben can’t make it: swap them after adding")).toBeInTheDocument();
    // Something was started here: it asks first.
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1" } });
    fireEvent.click(screen.getByRole("button", { name: "Use Novice four" }));
    expect(svc.addSavedBoat).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Use Novice four" }));
    await waitFor(() => expect(svc.addSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1", "ws-1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1/boat/b-used"));
  });

  it("aCrewThatCantBeUsedSaysWhyAndKeepsWhatWasStarted", async () => {
    svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0"], { name: "Novice four" })]);
    svc.addSavedBoat.mockRejectedValue(new Error("That boat or session no longer exists."));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Use Novice four" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t use Novice four. That boat or session no longer exists.");
    expect(screen.getByLabelText("Boat name")).toBeInTheDocument();
  });

  it("aSavedBoatHasNoKeepRowAndSavesThroughSaveSavedBoat", async () => {
    svc.savedBoatById.mockResolvedValue(savedBoat("s1", ["m0", "m1"], { name: "Novice four", colour: "#e5484d" }));
    await open({ mode: { kind: "saved", id: "s1" } });
    expect(screen.queryByRole("button", { name: "Save as crew" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Saved crew · Novice four" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "Novice four B" } });
    fireEvent.click(screen.getByRole("button", { name: "Save crew" }));
    await waitFor(() => expect(svc.saveSavedBoat).toHaveBeenCalledTimes(1));
    const [, id, draft] = svc.saveSavedBoat.mock.calls[0];
    expect(id).toBe("s1");
    expect(draft.name).toBe("Novice four B");
    expect(draft.colour).toBe("#E5484D");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats"));
  });

  it("aBoatWithNoNameIsNumberedAndASavedCrewNeedsOne", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b2", "ws-1", ["m2"], { name: "Boat 1" })]);
    await open();
    expect(screen.getByLabelText("Boat name")).toHaveAttribute("placeholder", "Boat 2");
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalledTimes(1));
    expect(svc.saveSessionBoat.mock.calls[0][3].name).toBe("Boat 2");
  });

  it("aNewSavedCrewNeedsAName", async () => {
    await open({ mode: { kind: "saved", id: null } });
    expect(screen.getByRole("button", { name: "Save crew" })).toBeDisabled();
    expect(screen.getByText("Give the crew a name to save it.")).toBeInTheDocument();
  });

  it("saveBoatShowsServerErrorAndKeepsDraft", async () => {
    svc.saveSessionBoat.mockRejectedValue(new Error("Ann is already in M1 four."));
    const router = await open();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "W1 four" } });
    fireEvent.click(row("Ann"));
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the boat. Ann is already in M1 four.");
    expect(screen.getByLabelText("Boat name")).toHaveValue("W1 four");
    expect(seat(/^Bow seat/)).toHaveAccessibleName(/Ann/);
    expect(router.state.location.pathname).toBe("/boats/crew");
    // Saving again after fixing it clears the message.
    svc.saveSessionBoat.mockResolvedValue("b-new");
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1"));
  });

  it("savingDoesNotAskToLeave", async () => {
    const confirm = vi.spyOn(window, "confirm");
    await open();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1"));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("leaving", () => {
  it("noAutosaveOnLeave", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = await open();
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1 four" } });
    fireEvent.click(row("Ann"));
    fireEvent.click(screen.getByRole("link", { name: "‹ Outing" }));
    expect(confirm).toHaveBeenCalledWith("Leave without saving?");
    expect(router.state.location.pathname).toBe("/boats/crew");
    expect(svc.saveSessionBoat).not.toHaveBeenCalled();
    // Leaving anyway still doesn't save.
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("link", { name: "‹ Outing" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/boats/session/ws-1"));
    expect(svc.saveSessionBoat).not.toHaveBeenCalled();
  });

  it("leavingWithoutChangesDoesNotAsk", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const router = await open();
    fireEvent.click(screen.getByRole("link", { name: "‹ Outing" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/boats/session/ws-1"));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("closingTheTabWithChangesWarns", async () => {
    await open();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1" } });
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe("deleting and loading", () => {
  it("deleteAsksFirstThenGoesBackToTheSession", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0"], { name: "M1 four" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    fireEvent.click(screen.getByText("Delete boat"));
    expect(screen.getByRole("dialog")).toHaveTextContent("Delete M1 four?");
    expect(screen.getByRole("dialog")).toHaveTextContent("It comes out of this outing, and off the Feed of everyone in it.");
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSessionBoat).toHaveBeenCalledWith({ tag: "client" }, "b1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1"));
  });

  it("aNewBoatHasNoDeleteButton", async () => {
    await open();
    expect(screen.queryByText("Delete boat")).not.toBeInTheDocument();
  });

  it("aDeleteErrorIsShown", async () => {
    svc.deleteSavedBoat.mockRejectedValue(new Error("Nope."));
    svc.savedBoatById.mockResolvedValue(savedBoat("s1", ["m0"], { name: "Novice four" }));
    await open({ mode: { kind: "saved", id: "s1" } });
    fireEvent.click(screen.getByText("Delete saved crew"));
    expect(screen.getByRole("dialog")).toHaveTextContent("It comes out of Saved crews. Outings it was used in keep their boats.");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t delete the boat. Nope.");
  });

  it("aLoadErrorOffersTryAgain", async () => {
    svc.sessionById.mockRejectedValueOnce(new Error("Offline."));
    const router = createMemoryRouter([{ path: "/", element: <CrewBoatPage clubId="c-1" runner={runner} mode={{ kind: "session", sessionId: "ws-1", boatId: null }} /> }]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the boat. Offline.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByLabelText("Boat name");
  });

  it("saysSoWhenThePredictionsFail", async () => {
    const failing: PredictionRunner = async () => { throw new Error("worker"); };
    await open({ runner: failing });
    expect(await screen.findByText("Predicted times aren’t available.")).toBeInTheDocument();
  });

  it("predictionsFailingStillLetsTheBoatBeCrewed", async () => {
    roster.loadRosterData.mockRejectedValue(new Error("No."));
    await open();
    expect(row("Ann")).toHaveTextContent("Stroke side");
    expect(row("Ann")).not.toHaveTextContent("2k pred.");
    expect(screen.getByText("Predicted times couldn’t be loaded.")).toBeInTheDocument();
  });
});

describe("the specialist-word hints", () => {
  const RIGGING = "Rigging: how the boat is set up for each seat (stroke side or bow side).";
  const TYPE = "Boat type: how many rowers, whether it has a cox, and sculling or sweep.";
  const openVersion = async () => {
    const router = createMemoryRouter([{ path: "/", element: <CrewBoatPage clubId="c-1" runner={runner} mode={{ kind: "session", sessionId: "ws-1", boatId: null }} /> }]);
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Boat name");
  };
  afterEach(() => localStorage.clear());

  it("rowingAndBoatTypeEachGetOneHintAfterTheirHeading", async () => {
    await openVersion();
    expect(screen.getAllByText(RIGGING)).toHaveLength(1);
    expect(screen.getAllByText(TYPE)).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Boat type" }).parentElement).toContainElement(screen.getByText(TYPE));
    expect(screen.getByRole("heading", { name: "Rigging" }).parentElement).toContainElement(screen.getByText(RIGGING));
  });

  it("hintsCloseToTheirButtonOnceSevenDaysOfUseAreRecorded", async () => {
    localStorage.setItem("rp.coach.hintDays", JSON.stringify(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07"]));
    await openVersion();
    expect(screen.getByText(RIGGING)).not.toBeVisible();
    expect(screen.getByText(TYPE)).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "About rigging" }));
    expect(screen.getByText(RIGGING)).toBeVisible();
  });

  it("aBoatWithNoNameYetSaysSo", async () => {
    await openVersion();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Untitled /);
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "M1 four" } });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("M1 four");
  });
});

describe("the dense layout", () => {
  const openVersion = async () => {
    const router = createMemoryRouter([{ path: "/", element: <CrewBoatPage clubId="c-1" runner={runner} mode={{ kind: "session", sessionId: "ws-1", boatId: null }} /> }]);
    const view = render(<RouterProvider router={router} />);
    await screen.findByLabelText("Boat name");
    return view;
  };
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("pageHasOnePrimaryAction", async () => {
    const { container } = await openVersion();
    const primaries = container.querySelectorAll(".d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent("Save boat");
  });

  it("eachHintSitsWithItsButtons", async () => {
    await openVersion();
    const typeHint = screen.getByText("Boat type: how many rowers, whether it has a cox, and sculling or sweep.");
    expect(typeHint.parentElement).toBe(screen.getByRole("group", { name: "Boat type" }).parentElement);
    const riggingHint = screen.getByText("Rigging: how the boat is set up for each seat (stroke side or bow side).");
    expect(riggingHint.parentElement!.nextElementSibling).toBe(screen.getByRole("radiogroup", { name: "Rigging" }));
  });
});
