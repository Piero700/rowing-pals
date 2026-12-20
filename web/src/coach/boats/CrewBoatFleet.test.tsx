import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PredictionRunner } from "../predictions/usePredictions";
import { at, water } from "../rules/testFixtures";
import { item } from "../fleet/fleetFixtures";
import { boat, member, savedBoat } from "./boatFixtures";
import { CrewBoatPage } from "./CrewBoatPage";
import type { CrewBoatPageProps } from "./CrewBoatPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  invitedTo: vi.fn(), savedBoats: vi.fn(), sessionById: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn(), savedBoatById: vi.fn(),
  saveSessionBoat: vi.fn(), saveSavedBoat: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const roster = vi.hoisted(() => ({ loadRosterData: vi.fn() }));
vi.mock("../predictions/rosterData", async (importActual) => ({ ...(await importActual<typeof import("../predictions/rosterData")>()), ...roster }));
const fleet = vi.hoisted(() => ({ loadFleetItems: vi.fn(), setBoatFleetItem: vi.fn(), setSavedBoatFleetItem: vi.fn() }));
vi.mock("../fleet/fleetService", async (importActual) => ({ ...(await importActual<typeof import("../fleet/fleetService")>()), ...fleet }));
vi.mock("../shell/useWide", () => ({ useWide: () => true }));

const members = ["Ann", "Ben", "Cat", "Dan"].map((n, i) => member(`m${i}`, n));
const session = water(at(2026, 12, 14, 7), { id: "ws-1", practiceId: "pr-1" });
const runner: PredictionRunner = async () => new Map();
const items = [item("w", "Wensum", { boatType: "4x" }), item("c", "Chet", { boatType: "4x", condition: "out" }), item("y", "Yare", { boatType: "8+" })];

async function open(props: Partial<CrewBoatPageProps> = {}) {
  const router = createMemoryRouter(
    [{ path: "/crew", element: <CrewBoatPage clubId="c-1" runner={runner} mode={{ kind: "session", sessionId: "ws-1", boatId: null }} {...props} /> }, { path: "*", element: <p>moved</p> }],
    { initialEntries: ["/crew"] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Boat name");
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal), ...Object.values(roster), ...Object.values(fleet)]) f.mockReset();
  cal.loadMembers.mockResolvedValue(members);
  roster.loadRosterData.mockResolvedValue(null);
  svc.sessionById.mockResolvedValue(session);
  svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "W quad", boatType: "4x", fleetItemId: "c" })]);
  svc.availabilityOf.mockResolvedValue({ available: new Set(members.map((m) => m.id)), cant: new Map() });
  svc.invitedTo.mockResolvedValue(new Set(members.map((m) => m.id)));
  svc.savedBoats.mockResolvedValue([]);
  svc.saveSessionBoat.mockResolvedValue("b1");
  svc.saveSavedBoat.mockResolvedValue("s1");
  fleet.loadFleetItems.mockResolvedValue(items);
  fleet.setBoatFleetItem.mockResolvedValue(undefined);
  fleet.setSavedBoatFleetItem.mockResolvedValue(undefined);
});

describe("Crewing a fleet boat", () => {
  it("aCrewInABoatOutOfActionIsFlaggedAndCanMove", async () => {
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    const picker = await screen.findByLabelText("Which boat");
    expect(screen.getAllByText("Chet is out of action").length).toBeGreaterThan(0);
    expect(screen.getByRole("alert")).toHaveTextContent("Chet is out of action. Pick another boat for this crew.");
    const options = within(picker).getAllByRole("option");
    // The crew's type first; the one they're in stays listed so it can be named.
    expect(options.map((o) => o.textContent)).toEqual(["Not chosen", "Chet · 4x · Out of action", "Wensum · 4x", "Yare · 8+"]);
    fireEvent.change(picker, { target: { value: "w" } });
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(fleet.setBoatFleetItem).toHaveBeenCalledWith({ tag: "client" }, "b1", "w"));
  });

  it("aBoatOutOfActionCantBePicked", async () => {
    svc.boatsOfSessions.mockResolvedValue([]);
    await open();
    const picker = await screen.findByLabelText("Which boat");
    const chet = within(picker).getByRole("option", { name: "Chet · 4x · Out of action" }) as HTMLOptionElement;
    expect(chet.disabled).toBe(true);
    expect(screen.getByText("Boats out of action can’t be picked.")).toBeInTheDocument();
  });

  it("anUnchangedBoatIsNotLinkedAgain", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0"], { name: "W quad", boatType: "4x", fleetItemId: "w" })]);
    await open({ mode: { kind: "session", sessionId: "ws-1", boatId: "b1" } });
    await screen.findByLabelText("Which boat");
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "W quad A" } });
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSessionBoat).toHaveBeenCalled());
    expect(fleet.setBoatFleetItem).not.toHaveBeenCalled();
  });

  it("aSavedCrewKeepsItsBoat", async () => {
    svc.savedBoatById.mockResolvedValue(savedBoat("s1", ["m0", "m1"], { name: "Novice double", boatType: "2x" }));
    await open({ mode: { kind: "saved", id: "s1" } });
    fireEvent.change(await screen.findByLabelText("Which boat"), { target: { value: "y" } });
    fireEvent.click(screen.getByRole("button", { name: "Save crew" }));
    await waitFor(() => expect(fleet.setSavedBoatFleetItem).toHaveBeenCalledWith({ tag: "client" }, "s1", "y"));
  });

  it("noFleetNoPicker", async () => {
    fleet.loadFleetItems.mockResolvedValue(null);
    await open();
    await waitFor(() => expect(fleet.loadFleetItems).toHaveBeenCalled());
    expect(screen.queryByLabelText("Which boat")).not.toBeInTheDocument();
  });
});
