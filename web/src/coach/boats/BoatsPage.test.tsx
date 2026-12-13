import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, water } from "../rules/testFixtures";
import { BoatsPage } from "./BoatsPage";
import { boat, member, savedBoat } from "./boatFixtures";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  sessionsFrom: vi.fn(), savedBoats: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn(), deleteSessionBoat: vi.fn(), deleteSavedBoat: vi.fn(),
  sessionById: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));

const NOW = at(2026, 12, 14, 9);
const names = ["Ann", "Ben", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon", "Kim"];
const members = names.map((n, i) => member(`m${i}`, n));
const today = water(at(2026, 12, 14, 7), { id: "ws-1", title: "Morning row", meetAt: "Boathouse, 06:45", plan: "3 x 2k" });
const later = water(at(2026, 12, 19, 8), { id: "ws-2", title: "Saturday long", practiceId: "pr-2" });
let boatsOf: Record<string, ReturnType<typeof boat>[]> = {};

function open(path = "/boats") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/boats/*" element={<BoatsPage clubId="c-1" now={NOW} />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  boatsOf = {
    "ws-1": [boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four", sentAt: new Date() }), boat("b2", "ws-1", ["m3", "m4", "m5", "m6", "m7"], { name: "W1 four" })],
    "ws-2": [],
  };
  svc.sessionsFrom.mockResolvedValue([today, later]);
  svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0", "m1"], { name: "Novice four", uses: 3 }), savedBoat("s2", ["m2"], { name: "Single", boatType: "1x", uses: 1 })]);
  svc.boatsOfSessions.mockImplementation(async (_c: unknown, ids: string[]) => ids.flatMap((id) => boatsOf[id] ?? []));
  svc.availabilityOf.mockResolvedValue({ available: new Set(["m0", "m1", "m8", "m9"]), cant: new Map() });
  svc.deleteSessionBoat.mockResolvedValue(undefined);
  svc.deleteSavedBoat.mockResolvedValue(undefined);
  cal.loadMembers.mockResolvedValue(members);
});

describe("Boats", () => {
  it("sessionsAndSavedSwitch", async () => {
    open();
    expect(await screen.findByText("Morning row")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Boats" })).toBeInTheDocument();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
    expect(screen.queryByText("Novice four")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    expect(screen.getByText("Novice four")).toBeInTheDocument();
    expect(screen.getByText("Used 3 times")).toBeInTheDocument();
    expect(screen.getByText("Used once")).toBeInTheDocument();
    expect(screen.getByText(/^Crews you put out again and again/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New saved boat" })).toHaveAttribute("href", "/boats/saved/new");
    expect(screen.queryByText("Morning row")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Sessions" }));
    expect(screen.getByText("Morning row")).toBeInTheDocument();
  });

  it("aRowerInTwoBoatsCountsOnce", async () => {
    open();
    await screen.findByText("Morning row");
    // Two boats; M3 is in both and counts once: 4 + 5 - 1.
    expect(screen.getByText("2 boats · 8 rowers")).toBeInTheDocument();
    expect(screen.getByText("Meet at Boathouse, 06:45")).toBeInTheDocument();
    expect(screen.getByText("Sent")).toBeInTheDocument();
    expect(screen.getByText("Not sent")).toBeInTheDocument();
    expect(screen.getByText("No boats yet. Open the session to add them.")).toBeInTheDocument();
  });

  it("todayHeaderCounts", async () => {
    boatsOf["ws-1"] = [boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" }), boat("b2", "ws-1", ["m4", "m5", "m6", "m7", "m8"])];
    open();
    await screen.findByText("Morning row");
    expect(screen.getByText("2 boats · 9 rowers")).toBeInTheDocument();
  });

  it("notInBoatYetNextSessionOnly", async () => {
    open();
    await screen.findByText("Morning row");
    // The next session is today's: m0 and m1 are in M1 four, m8 and m9 said they can go and are not seated.
    expect(screen.getByRole("heading", { name: "Not in a boat yet" })).toBeInTheDocument();
    expect(screen.getByText("Ivy")).toBeInTheDocument();
    expect(screen.getByText("Jon")).toBeInTheDocument();
    expect(screen.queryByText("Ann", { selector: ".bt-person" })).not.toBeInTheDocument();
    expect(screen.getByText("Going on Monday but not seated in a boat.")).toBeInTheDocument();
    expect(svc.availabilityOf).toHaveBeenCalledTimes(1);
    expect(svc.availabilityOf.mock.calls[0][1]).toBe(today);
  });

  it("noNotInBoatYetWithoutAvailability", async () => {
    svc.availabilityOf.mockResolvedValue(null);
    open();
    await screen.findByText("Morning row");
    expect(screen.queryByText("Not in a boat yet")).not.toBeInTheDocument();
  });

  it("deleteTileAsksFirst", async () => {
    open();
    await screen.findByText("Morning row");
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Delete M1 four?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSessionBoat).toHaveBeenCalledWith({ tag: "client" }, "b1"));
  });

  it("deleteSavedBoatAsksFirst", async () => {
    open();
    await screen.findByText("Morning row");
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Novice four" }));
    expect(svc.deleteSavedBoat).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1"));
  });

  it("aBoatTileOpensItsCrewingPage", async () => {
    open();
    await screen.findByText("Morning row");
    expect(screen.getByRole("link", { name: "M1 four, 4−" })).toHaveAttribute("href", "/boats/session/ws-1/boat/b1");
  });

  it("showsTheDatabaseMessageWhenLoadingFails", async () => {
    svc.sessionsFrom.mockRejectedValue(new Error("permission denied"));
    open();
    expect(await screen.findByText("Couldn’t load boats. permission denied")).toBeInTheDocument();
  });

  it("emptyStateAndNewSessionButton", async () => {
    svc.sessionsFrom.mockResolvedValue([]);
    open();
    expect(await screen.findByText(/^No water sessions coming up\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New water session" })).toHaveAttribute("href", "/boats/new");
  });
});
