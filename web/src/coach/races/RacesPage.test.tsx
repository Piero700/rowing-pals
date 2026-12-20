import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RaceBoat, RaceData } from "./raceModel";
import type { RaceDetail } from "./raceService";
import { RacesPage, raceIdFrom } from "./RacesPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const cal = vi.hoisted(() => ({ loadEvent: vi.fn(), loadEventAnswers: vi.fn(), loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const svc = vi.hoisted(() => ({
  loadRaceData: vi.fn(), loadRaceDetail: vi.fn(), saveRaceEntry: vi.fn(), setRaceEntriesMeta: vi.fn(), addRaceFee: vi.fn(), setRaceSeat: vi.fn(),
  publishRaceTravel: vi.fn(), saveRaceVehicle: vi.fn(), deleteRaceVehicle: vi.fn(),
}));
vi.mock("./raceService", async (importActual) => ({ ...(await importActual<typeof import("./raceService")>()), ...svc }));
vi.mock("../boats/WaterSessionPage", () => ({ WaterSessionPage: (p: { seed: object; boatLink: (o: string, b: string | null) => string }) =>
  <div data-testid="boats">{JSON.stringify(p.seed)} {p.boatLink("ws", "b1")}</div> }));
vi.mock("../boats/CrewBoatPage", () => ({ CrewBoatPage: (p: { mode: object; back: string }) => <div data-testid="crewing">{JSON.stringify([p.mode, p.back])}</div> }));

const now = new Date(2026, 11, 28, 12);
const people = new Map([
  ["ann", { id: "ann", name: "Ann Ash", category: "senior" as const }], ["eve", { id: "eve", name: "Eve Elm", category: "senior" as const }],
  ["fay", { id: "fay", name: "Fay Fox", category: "senior" as const }], ["ola", { id: "ola", name: "Ola Park", category: "senior" as const }],
]);
const race = { id: "cam", clubId: "c", name: "Head of the Cam", firstDay: "2027-01-23", lastDay: "2027-01-23", place: "Cambridge", squadIds: [],
  entriesCloseOn: "2027-01-08", entryFeePence: 1200, travelPublishedAt: null };
const boats: RaceBoat[] = [
  { id: "m8", eventId: "cam", sessionId: "ws", name: "M8+ A", boatType: "8+", fleetItemId: "yare", seats: [{ seat: 1, userId: "ann" }] },
  { id: "w8", eventId: "cam", sessionId: "ws", name: "W8+", boatType: "8+", fleetItemId: null, seats: [{ seat: 0, userId: "ola" }, { seat: 1, userId: "eve" }, { seat: 2, userId: "fay" }] },
  { id: "m8b", eventId: "cam", sessionId: "ws", name: "M8+ B", boatType: "8+", fleetItemId: null, seats: [] },
];
const listData = (): RaceData & { columns: boolean } => ({
  columns: true, races: [race, { ...race, id: "old", name: "Norwich Head", firstDay: "2026-12-20", lastDay: "2026-12-20", place: "Norwich" }],
  boats, people, rules: {}, fees: new Map(), vehicles: new Map(), numbers: new Map([["ann", "A1"], ["ola", "O1"]]),
  entries: new Map([["m8", { boatId: "m8", category: "Senior · IM3", enteredAt: new Date() }]]),
});
const detail = (over: Partial<RaceDetail> = {}): RaceDetail => ({
  ready: true, race, boats, people, rules: {}, numbers: new Map([["ann", "A1"], ["ola", "O1"]]), fee: null, isAdmin: true,
  entries: new Map([["m8", { boatId: "m8", category: "Senior · IM3", enteredAt: new Date() }]]),
  vehicles: [{ id: "car", eventId: "cam", kind: "car", label: null, driverId: "ann", seats: 3, leavesAt: "06:15", leavesFrom: "Uni Village", loadAt: null, note: null, position: 0, boatIds: [], itemIds: [] }],
  seats: [{ vehicleId: "car", userId: "eve" }], drivers: [{ userId: "ann", drives: "car", seats: 3 }],
  fleet: new Map([["yare", { id: "yare", kind: "boat", name: "Yare", boatType: "8+", condition: "ok" }]]),
  ...over,
});

function open(path: string) {
  const router = createMemoryRouter([{ path: "/races", element: <RacesPage clubId="c" now={now} /> }, { path: "/races/:eventId", element: <RacesPage clubId="c" now={now} /> }],
    { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  for (const f of [...Object.values(cal), ...Object.values(svc)]) f.mockReset();
  cal.loadEvent.mockResolvedValue({ ...race, kind: "race", note: null, asksAvailability: true });
  cal.loadSquads.mockResolvedValue([]);
  cal.loadMembers.mockResolvedValue([{ id: "ann", displayName: "Ann Ash", side: null, gender: null, category: null }]);
  cal.loadEventAnswers.mockResolvedValue({ audience: new Set(["ann"]), responses: [{ eventId: "cam", userId: "ann", canCome: true, reason: null }] });
  svc.loadRaceData.mockResolvedValue(listData());
  svc.loadRaceDetail.mockResolvedValue(detail());
  for (const f of [svc.saveRaceEntry, svc.setRaceEntriesMeta, svc.setRaceSeat, svc.saveRaceVehicle, svc.deleteRaceVehicle]) f.mockResolvedValue(undefined);
  svc.addRaceFee.mockResolvedValue("fee-1");
  svc.publishRaceTravel.mockResolvedValue(3);
});

describe("the Races list", () => {
  it("listsComingUpWithWhatStillNeedsDoing", async () => {
    open("/races");
    const table = await screen.findByRole("table", { name: "Coming up" });
    const row = within(table).getByRole("row", { name: /Head of the Cam/ });
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual([
      "Sat 23 Jan", "Cambridge", "2", "1 of 2", "Fri 8 Jan", "2 missing", "Not in Payments yet", "Not started",
    ]);
    expect(within(row).getByRole("link", { name: "Head of the Cam" })).toHaveAttribute("href", "/races/cam");
    expect(screen.getByText("/ 2026/27 season")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add race" })).toHaveAttribute("href", "/calendar/event/new?day=2026-12-28&kind=race");
    fireEvent.click(screen.getByRole("button", { name: "Past 1" }));
    expect(within(screen.getByRole("table", { name: "Past" })).getByText("Norwich Head")).toBeInTheDocument();
  });

  it("beforeTheMigrationKeepsTheColumnsItCanFill", async () => {
    svc.loadRaceData.mockResolvedValue({ ...listData(), entries: null, columns: false });
    open("/races");
    await screen.findByRole("table", { name: "Coming up" });
    expect(screen.queryByRole("columnheader", { name: "Entries close" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Entered" })).toBeInTheDocument();
  });

  it("aLoadErrorOffersTryAgain", async () => {
    svc.loadRaceData.mockRejectedValueOnce(new Error("Offline."));
    open("/races");
    expect(await screen.findByText("Couldn’t load the races. Offline.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table", { name: "Coming up" })).toBeInTheDocument();
  });
});

describe("a race's page", () => {
  it("hasFourTabsAndOpensOnWhoCanRace", async () => {
    open("/races/cam");
    expect(await screen.findByRole("heading", { level: 1, name: "Head of the Cam" })).toBeInTheDocument();
    const tabs = await screen.findByRole("navigation", { name: "Race sections" });
    await waitFor(() => expect(within(tabs).getAllByRole("link").map((l) => l.textContent)).toEqual(["Who can race", "Boats", "Entries", "Travel"]));
    expect(within(tabs).getByRole("link", { name: "Who can race" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Back to Races" })).toHaveAttribute("href", "/races");
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/calendar/event/cam/edit?day=2027-01-23");
    expect(screen.getByRole("button", { name: /Delete race/ })).toBeInTheDocument();
  });

  it("beforeTheMigrationHasWhoCanRaceAndBoatsOnly", async () => {
    svc.loadRaceDetail.mockResolvedValue(detail({ ready: false }));
    open("/races/cam?tab=entries");
    const tabs = await screen.findByRole("navigation", { name: "Race sections" });
    await waitFor(() => expect(svc.loadRaceDetail).toHaveBeenCalled());
    expect(within(tabs).getAllByRole("link").map((l) => l.textContent)).toEqual(["Who can race", "Boats"]);
  });

  it("boatsOpenOnTheRacesOwnPage", async () => {
    open("/races/cam?tab=boats");
    expect(await screen.findByTestId("boats")).toHaveTextContent('{"day":null,"practiceId":null,"eventId":"cam"} /races/cam?tab=boats&outing=ws&boat=b1');
  });

  it("aBoatIsCrewedOnTheBoatsTab", async () => {
    open("/races/cam?outing=ws&boat=b1");
    expect(await screen.findByTestId("crewing")).toHaveTextContent('[{"kind":"session","sessionId":"ws","boatId":"b1"},"/races/cam?tab=boats"]');
  });
});

describe("the Entries tab", () => {
  it("showsEachCrewAndMarksOneEntered", async () => {
    open("/races/cam?tab=entries");
    const table = await screen.findByRole("table", { name: "Entries" });
    const w8 = within(table).getByRole("row", { name: /W8\+/ });
    expect(within(w8).getAllByRole("cell").map((c) => c.textContent)).toEqual(["", "2 missing", "Not entered", "£36", "Mark entered"]);
    expect(within(table).getByRole("row", { name: /M8\+ A/ })).toHaveTextContent("Yare");
    expect(within(table).getByRole("row", { name: /M8\+ B/ })).toHaveTextContent("Not crewed yet");
    expect(within(table).getByRole("link", { name: "Crew boat" })).toHaveAttribute("href", "/races/cam?tab=boats&outing=ws&boat=m8b");
    fireEvent.click(within(w8).getByRole("button", { name: "Mark entered" }));
    await waitFor(() => expect(svc.saveRaceEntry).toHaveBeenCalledWith({ tag: "client" }, "w8", null, true));
    expect(screen.getByRole("link", { name: "Remind Eve Elm and Fay Fox to add their numbers" }).getAttribute("href")).toContain("wa.me");
  });

  it("savesACategoryAndUndoesAnEntry", async () => {
    open("/races/cam?tab=entries");
    const box = await screen.findByLabelText("Category, W8+");
    fireEvent.change(box, { target: { value: "Senior · IM3" } });
    fireEvent.blur(box);
    await waitFor(() => expect(svc.saveRaceEntry).toHaveBeenCalledWith({ tag: "client" }, "w8", "Senior · IM3", false));
    fireEvent.click(screen.getByRole("button", { name: "More for M8+ A" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mark not entered" }));
    await waitFor(() => expect(svc.saveRaceEntry).toHaveBeenCalledWith({ tag: "client" }, "m8", "Senior · IM3", false));
  });

  it("theFeePerSeatAndClosingDaySave", async () => {
    open("/races/cam?tab=entries");
    const fee = await screen.findByLabelText("Fee per seat");
    expect(fee).toHaveValue("12");
    fireEvent.change(fee, { target: { value: "13.50" } });
    fireEvent.blur(fee);
    await waitFor(() => expect(svc.setRaceEntriesMeta).toHaveBeenCalledWith({ tag: "client" }, "cam", "2027-01-08", 1350));
    const closes = screen.getByLabelText("Entries close");
    // A year typed digit by digit reports 0002, 0020, … as it goes: nothing is saved until the box is left.
    fireEvent.change(closes, { target: { value: "0002-01-10" } });
    expect(svc.setRaceEntriesMeta).not.toHaveBeenCalledWith({ tag: "client" }, "cam", "0002-01-10", expect.anything());
    fireEvent.change(closes, { target: { value: "2027-01-10" } });
    fireEvent.blur(closes);
    await waitFor(() => expect(svc.setRaceEntriesMeta).toHaveBeenCalledWith({ tag: "client" }, "cam", "2027-01-10", 1200));
    fireEvent.change(fee, { target: { value: "lots" } });
    fireEvent.blur(fee);
    expect(await screen.findByText("Enter the fee per seat in pounds, like 12 or 12.50.")).toBeInTheDocument();
  });

  it("anAdminAddsTheEntryFeeToPayments", async () => {
    open("/races/cam?tab=entries");
    fireEvent.click(await screen.findByRole("button", { name: "Add entry fee to Payments" }));
    const dialog = screen.getByRole("dialog", { name: "Add entry fee to Payments" });
    expect(within(dialog).getByText("4 people in the crews, coxes included")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Title")).toHaveValue("Head of the Cam entry");
    expect(within(dialog).getByLabelText("Due")).toHaveValue("2027-01-08");
    fireEvent.change(within(dialog).getByLabelText("How to pay"), { target: { value: "Bank transfer" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add fee" }));
    await waitFor(() => expect(svc.addRaceFee).toHaveBeenCalledWith({ tag: "client" }, "cam", { title: "Head of the Cam entry", dueOn: "2027-01-08", howToPay: "Bank transfer", alert: true }));
  });

  it("withNoFeePerSeatTheButtonSaysWhatToDoFirst", async () => {
    const d = detail();
    svc.loadRaceDetail.mockResolvedValue({ ...d, race: { ...d.race, entryFeePence: null } });
    open("/races/cam?tab=entries");
    expect(await screen.findByRole("button", { name: "Add entry fee to Payments" })).toBeDisabled();
    expect(screen.getByText("Set the fee per seat first.")).toBeInTheDocument();
  });

  it("aCoachWhoIsNotAnAdminSeesTheFeeStatusOnly", async () => {
    svc.loadRaceDetail.mockResolvedValue(detail({ isAdmin: false, fee: { id: "f", eventId: "cam", members: [{ userId: "ann", status: "paid" }, { userId: "eve", status: "owed" }] } }));
    open("/races/cam?tab=entries");
    await screen.findByRole("table", { name: "Entries" });
    expect(screen.queryByRole("button", { name: /Add entry fee/ })).not.toBeInTheDocument();
    expect(screen.getByText("1 of 2 paid")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "1 of 2 paid" })).not.toBeInTheDocument();
  });
});

describe("the Travel tab", () => {
  it("listsVehiclesAndWhoHasNoSeat", async () => {
    open("/races/cam?tab=travel");
    const car = await screen.findByRole("region", { name: "Ann’s car" });
    expect(car).toHaveTextContent("Leaves Uni Village 06:15");
    expect(car).toHaveTextContent("Eve Elm");
    expect(car).toHaveTextContent("1 seat free");
    const panel = screen.getByRole("complementary", { name: "No seat yet" });
    expect(within(panel).getByRole("heading", { name: "No seat yet 2" })).toBeInTheDocument();
    expect(within(panel).getByText("Ola Park")).toBeInTheDocument();
    expect(within(panel).getByText("Cox")).toBeInTheDocument();
    expect(within(panel).getByText("Car · 3 seats")).toBeInTheDocument();
    expect(screen.getByText("· 4 racing", { exact: false })).toBeInTheDocument();
  });

  it("moveToPutsSomeoneInACar", async () => {
    open("/races/cam?tab=travel");
    fireEvent.click(await screen.findByRole("button", { name: "Move Fay Fox to…" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ann’s car · 1 seat free" }));
    await waitFor(() => expect(svc.setRaceSeat).toHaveBeenCalledWith({ tag: "client" }, "cam", "fay", "car"));
    fireEvent.click(screen.getByRole("button", { name: "Move Eve Elm to…" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "No seat yet" }));
    await waitFor(() => expect(svc.setRaceSeat).toHaveBeenCalledWith({ tag: "client" }, "cam", "eve", null));
  });

  it("aRefusalIsShownAsTheDatabaseSaysIt", async () => {
    svc.setRaceSeat.mockRejectedValueOnce(new Error("It's full."));
    open("/races/cam?tab=travel");
    fireEvent.click(await screen.findByRole("button", { name: "Move Fay Fox to…" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ann’s car · 1 seat free" }));
    expect(await screen.findByText("Couldn’t move Fay Fox. It's full.")).toBeInTheDocument();
  });

  it("addsAMinibus", async () => {
    open("/races/cam?tab=travel");
    fireEvent.click(await screen.findByRole("button", { name: "Add minibus" }));
    const dialog = screen.getByRole("dialog", { name: "Add minibus" });
    fireEvent.change(within(dialog).getByLabelText("Driver"), { target: { value: "ola" } });
    fireEvent.change(within(dialog).getByLabelText("Leaves at"), { target: { value: "06:00" } });
    fireEvent.change(within(dialog).getByLabelText("Leaves from"), { target: { value: "boathouse" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.saveRaceVehicle).toHaveBeenCalledWith({ tag: "client" }, null, "cam", expect.objectContaining({
      kind: "minibus", driverId: "ola", seats: 15, leavesAt: "06:00", leavesFrom: "boathouse",
    })));
  });

  it("publishTravelAsksFirstThenTellsThem", async () => {
    open("/races/cam?tab=travel");
    fireEvent.click(await screen.findByRole("button", { name: "Publish travel" }));
    const ask = screen.getByRole("dialog", { name: "Publish travel?" });
    expect(ask).toHaveTextContent("2 rowers in a crew still have no seat.");
    fireEvent.click(within(ask).getByRole("button", { name: /Publish travel/ }));
    await waitFor(() => expect(svc.publishRaceTravel).toHaveBeenCalledWith({ tag: "client" }, "cam"));
  });
});

describe("raceIdFrom", () => {
  it("readsTheIdHoweverTheRouteIsWritten", () => {
    expect(raceIdFrom({ eventId: "a" }, "/races/a")).toBe("a");
    expect(raceIdFrom({ "*": "b" }, "/races/b")).toBe("b");
    expect(raceIdFrom({}, "/races/c")).toBe("c");
    expect(raceIdFrom({}, "/races")).toBeNull();
    expect(raceIdFrom({ "*": "" }, "/races/")).toBeNull();
  });
});
