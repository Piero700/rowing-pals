// A race's entries close day and fee per seat in its editor (decision 137).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventEditor } from "./EventEditor";
import { newEventState, problem, raceMetaChanged, raceMetaOf, stateFromEvent } from "./eventEditorModel";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMembers: vi.fn(), loadEvent: vi.fn(), saveEvent: vi.fn(), deleteEvent: vi.fn() }));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc, loadRowers: svc.loadMembers }));
const races = vi.hoisted(() => ({ loadRaceMeta: vi.fn(), raceMetaAvailable: vi.fn(), setRaceEntriesMeta: vi.fn() }));
vi.mock("../races/raceService", async (importActual) => ({ ...(await importActual<typeof import("../races/raceService")>()), ...races }));

const stored = {
  id: "e-1", clubId: "c-1", kind: "race" as const, name: "Norwich Head", firstDay: "2026-12-19", lastDay: "2026-12-19",
  place: "River Wensum", note: null, asksAvailability: true, squadIds: [],
};

function open(path: string) {
  const router = createMemoryRouter(
    [{ path: "/calendar/event/new", element: <EventEditor clubId="c-1" /> }, { path: "/calendar/event/:id/edit", element: <EventEditor clubId="c-1" /> },
      { path: "/calendar/:day", element: <p>week</p> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(races)]) f.mockReset();
  svc.loadSquads.mockResolvedValue([]);
  svc.loadMembers.mockResolvedValue([]);
  svc.loadEvent.mockResolvedValue(stored);
  svc.saveEvent.mockImplementation(async (_c: unknown, id: string | null) => id ?? "e-new");
  races.loadRaceMeta.mockResolvedValue({ entriesCloseOn: "2026-12-05", entryFeePence: 1200 });
  races.raceMetaAvailable.mockResolvedValue(true);
  races.setRaceEntriesMeta.mockResolvedValue(undefined);
});

describe("the model", () => {
  it("readsAndWritesTheTwoValues", () => {
    const s = stateFromEvent(stored, { entriesCloseOn: "2026-12-05", entryFeePence: 1250 });
    expect(s.entryFee).toBe("12.50");
    expect(raceMetaOf(s)).toEqual({ entriesCloseOn: "2026-12-05", entryFeePence: 1250 });
    expect(raceMetaChanged(s, { entriesCloseOn: "2026-12-05", entryFeePence: 1250 })).toBe(false);
    expect(raceMetaChanged({ ...s, entryFee: "" }, { entriesCloseOn: "2026-12-05", entryFeePence: 1250 })).toBe(true);
    expect(raceMetaChanged({ ...s, kind: "event", entryFee: "" }, null)).toBe(false);
    expect(problem({ ...newEventState(new Date()), name: "X", entryFee: "abc" })).toBe("Enter the fee per seat in pounds, like 12 or 12.50.");
    expect(problem({ ...newEventState(new Date(), "event"), name: "X", entryFee: "abc" })).toBeNull();
  });
});

describe("the editor", () => {
  it("anEditedRaceSavesItsEntriesCloseAndFee", async () => {
    open("/calendar/event/e-1/edit?day=2026-12-19");
    const fee = await screen.findByLabelText("Fee per seat");
    expect(fee).toHaveValue("12");
    expect(screen.getByLabelText("Entries close")).toHaveValue("2026-12-05");
    fireEvent.change(fee, { target: { value: "14" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(races.setRaceEntriesMeta).toHaveBeenCalledWith({ tag: "client" }, "e-1", "2026-12-05", 1400));
    expect(await screen.findByText("week")).toBeInTheDocument();
  });

  it("unchangedValuesAreNotWrittenAgain", async () => {
    open("/calendar/event/e-1/edit?day=2026-12-19");
    fireEvent.change(await screen.findByLabelText("Place"), { target: { value: "Norwich" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("week")).toBeInTheDocument();
    expect(races.setRaceEntriesMeta).not.toHaveBeenCalled();
  });

  it("aNewRaceGetsThemOnceMade", async () => {
    open("/calendar/event/new?day=2026-12-14&kind=race");
    fireEvent.change(await screen.findByLabelText("Fee per seat"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Head of the Cam" } });
    fireEvent.change(screen.getByLabelText("Entries close"), { target: { value: "2026-12-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Add race" }));
    await waitFor(() => expect(races.setRaceEntriesMeta).toHaveBeenCalledWith({ tag: "client" }, "e-new", "2026-12-10", 1200));
  });

  it("aFailedWriteKeepsAnEditOpen", async () => {
    races.setRaceEntriesMeta.mockRejectedValueOnce(new Error("Enter the fee per seat."));
    open("/calendar/event/e-1/edit?day=2026-12-19");
    fireEvent.change(await screen.findByLabelText("Fee per seat"), { target: { value: "14" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Couldn’t save it. The race is saved, but not its entries close day and fee per seat. Enter the fee per seat.")).toBeInTheDocument();
  });

  it("beforeTheMigrationTheFieldsHide", async () => {
    races.loadRaceMeta.mockResolvedValue(null);
    open("/calendar/event/e-1/edit?day=2026-12-19");
    await screen.findByLabelText("Name");
    expect(screen.queryByLabelText("Fee per seat")).not.toBeInTheDocument();
  });

  it("anOtherEventHasNoFee", async () => {
    open("/calendar/event/new?day=2026-12-14&kind=event");
    await screen.findByLabelText("Name");
    await waitFor(() => expect(races.raceMetaAvailable).toHaveBeenCalled());
    expect(screen.queryByLabelText("Fee per seat")).not.toBeInTheDocument();
  });
});
