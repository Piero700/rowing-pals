// The default saved boat beside the list at /boats, with the real crewing page: saving or deleting it keeps the same
// address, so the list must still read again and the page must start fresh (and guarded).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { BoatsPage } from "./BoatsPage";
import { member, savedBoat } from "./boatFixtures";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  sessionsFrom: vi.fn(), savedBoats: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn(), savedBoatById: vi.fn(),
  saveSavedBoat: vi.fn(), deleteSavedBoat: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
vi.mock("../predictions/rosterData", async (importActual) => ({
  ...(await importActual<typeof import("../predictions/rosterData")>()), loadRosterData: vi.fn().mockRejectedValue(new Error("no")),
}));
vi.mock("../predictions/usePredictions", () => ({ usePredictions: () => ({ predictions: new Map(), error: null, pending: false }) }));

let saved: ReturnType<typeof savedBoat>[] = [];

function open() {
  const router = createMemoryRouter([{ path: "/boats/*", element: <BoatsPage clubId="c-1" now={at(2026, 12, 14, 9)} /> }], { initialEntries: ["/boats"] });
  render(<RouterProvider router={router} />);
  return router;
}
const nameField = () => screen.findByLabelText("Boat name") as Promise<HTMLInputElement>;
const list = () => document.querySelector(".coach-split-list") as HTMLElement;

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  saved = [savedBoat("s1", ["m0"], { name: "Novice four" })];
  cal.loadMembers.mockResolvedValue([member("m0", "Ann")]);
  svc.sessionsFrom.mockResolvedValue([]);
  svc.boatsOfSessions.mockResolvedValue([]);
  svc.availabilityOf.mockResolvedValue(null);
  svc.savedBoats.mockImplementation(async () => saved);
  svc.savedBoatById.mockImplementation(async (_c: unknown, id: string) => saved.find((b) => b.id === id));
  svc.saveSavedBoat.mockImplementation(async (_c: unknown, id: string, d: { name: string }) => {
    saved = saved.map((b) => (b.id === id ? { ...b, name: d.name } : b));
    return id;
  });
  svc.deleteSavedBoat.mockImplementation(async (_c: unknown, id: string) => {
    saved = saved.filter((b) => b.id !== id);
  });
});

describe("the default saved boat at /boats", () => {
  it("savingUpdatesTheListAndStartsFreshAndGuarded", async () => {
    const router = open();
    const field = await nameField();
    expect(field.value).toBe("Novice four");
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    fireEvent.change(field, { target: { value: "Novice four B" } });
    fireEvent.click(screen.getByRole("button", { name: "Save boat" }));
    await waitFor(() => expect(svc.saveSavedBoat).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(list()).getByText("Novice four B")).toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/boats");
    // The page is a fresh one on the saved boat: unchanged, so closing the tab is not warned, then edited, so it is.
    await waitFor(() => expect((screen.getByLabelText("Boat name") as HTMLInputElement).value).toBe("Novice four B"));
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.change(screen.getByLabelText("Boat name"), { target: { value: "Novice four C" } });
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it("deletingRemovesItFromTheListAndClearsThePage", async () => {
    open();
    await nameField();
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    fireEvent.click(screen.getByText("Delete boat"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1"));
    await waitFor(() => expect(within(list()).queryByText("Novice four")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Boat name")).not.toBeInTheDocument();
  });
});
