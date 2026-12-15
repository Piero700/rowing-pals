import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LandSessionEditor } from "./LandSessionEditor";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});
const cal = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const rowers = vi.hoisted(() => ({ clubTests: vi.fn() }));
vi.mock("../rowers/rowersService", async (importActual) => ({ ...(await importActual<typeof import("../rowers/rowersService")>()), ...rowers }));
const svc = vi.hoisted(() => ({ createWorkout: vi.fn(), updateWorkout: vi.fn(), loadWorkout: vi.fn() }));
vi.mock("./workoutService", async (importActual) => ({ ...(await importActual<typeof import("./workoutService")>()), ...svc }));

const members = Array.from({ length: 12 }, (_, i) => ({ id: `m${i + 1}`, displayName: `Rower ${i + 1}`, side: null, gender: null, category: null }));
const squads = [
  { id: "s-1", name: "Senior men", memberIds: ["m1", "m2", "m3"] },
  { id: "s-2", name: "Novice women", memberIds: ["m4", "m5"] },
];

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
async function open(path: string) {
  const router = createMemoryRouter(
    [{ path: "/workouts/new", element: <><LandSessionEditor clubId="c-1" workoutId={null} /><Where /></> },
      { path: "/workouts/:id/edit", element: <><LandSessionEditor clubId="c-1" workoutId="w-1" /><Where /></> },
      { path: "/workouts", element: <Where /> },
      { path: "/workouts/:id", element: <Where /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Date");
  return router;
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = (name = "Set") => fireEvent.click(screen.getByRole("button", { name }));

function addPiece(distance: string) {
  fireEvent.click(screen.getByRole("button", { name: "+ Add piece" }));
  type("Distance", distance);
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal), ...Object.values(rowers), guard]) f.mockReset();
  cal.loadSquads.mockResolvedValue(squads);
  cal.loadMembers.mockResolvedValue(members);
  rowers.clubTests.mockResolvedValue([]);
  svc.createWorkout.mockResolvedValue("w-new");
  svc.updateWorkout.mockResolvedValue(undefined);
});

describe("the erg session editor", () => {
  it("titleWrittenFromPieces", async () => {
    await open("/workouts/new?day=2026-12-16");
    expect(screen.getByLabelText("Title")).toHaveAttribute("placeholder", "From the pieces");
    addPiece("500");
    fireEvent.click(screen.getByRole("button", { name: "+ Add piece" }));
    type("Distance", "500");
    fireEvent.click(screen.getByRole("button", { name: "More reps" }));
    fireEvent.click(screen.getByRole("button", { name: "More reps" }));
    fireEvent.click(screen.getByRole("button", { name: "More reps" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByLabelText("Title")).toHaveAttribute("placeholder", "1 × 500m + 4 × 500m");
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    expect(svc.createWorkout.mock.calls[0][1].title).toBe("1 × 500m + 4 × 500m");
  });

  it("a typed title wins over the one written from the pieces", async () => {
    await open("/workouts/new?day=2026-12-16");
    addPiece("2000");
    type("Title", "Monday steady");
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    expect(svc.createWorkout.mock.calls[0][1]).toMatchObject({ title: "Monday steady", zone: "UT2", startTime: null, audience: "club" });
  });

  it("zoneHiddenOnTestDay", async () => {
    await open("/workouts/new?day=2026-12-16");
    expect(screen.getByLabelText("Zone")).toBeInTheDocument();
    expect(screen.queryByLabelText("Test")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Test day" }));
    expect(screen.queryByLabelText("Zone")).toBeNull();
    expect(screen.getByLabelText("Test")).toBeInTheDocument();
  });

  it("a test day needs the test, and its title is written from it", async () => {
    await open("/workouts/new?day=2026-12-16");
    fireEvent.click(screen.getByRole("checkbox", { name: "Test day" }));
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
    expect(screen.getByText("Add a piece, or give the session a title.")).toBeInTheDocument();
    type("Test", "2k");
    expect(screen.getByLabelText("Title")).toHaveAttribute("placeholder", "2k test");
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    expect(svc.createWorkout.mock.calls[0][1]).toMatchObject({ title: "2k test", testKey: "2k" });
  });

  it("forWholeClubSquadsRowers", async () => {
    await open("/workouts/new?day=2026-12-16");
    expect(screen.getByText(/^12 rowers get/)).toHaveTextContent("12 rowers get “New workout from your coach”.");
    expect(screen.getByText("Whole club", { selector: ".grouped-row-value span" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Squads" }));
    expect(screen.getByText(/^0 rowers get/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Senior men" }));
    fireEvent.click(screen.getByRole("button", { name: "Novice women" }));
    expect(screen.getByText(/^5 rowers get/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Rowers" }));
    fireEvent.click(screen.getByRole("button", { name: "Rower 7" }));
    expect(screen.getByText(/^1 rower get/)).toBeInTheDocument();
    expect(screen.getByText("Rower 7", { selector: ".grouped-row-value span" })).toBeInTheDocument();
    addPiece("2000");
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    expect(svc.createWorkout.mock.calls[0][1]).toMatchObject({ audience: "rowers", rowerIds: ["m7"] });
  });

  it("squads and rowers need a choice before Set", async () => {
    await open("/workouts/new?day=2026-12-16");
    addPiece("2000");
    fireEvent.click(screen.getByRole("radio", { name: "Squads" }));
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
    expect(screen.getByText("Choose at least one squad.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Rowers" }));
    expect(screen.getByText("Choose at least one rower.")).toBeInTheDocument();
  });

  it("the time is sent as HH:mm", async () => {
    await open("/workouts/new?day=2026-12-16");
    addPiece("2000");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByLabelText("Time")).toHaveValue("06:30");
    type("Time", "17:45");
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    expect(svc.createWorkout.mock.calls[0][1].startTime).toBe("17:45");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/workouts"));
  });

  it("editorGuardsUnsaved", async () => {
    await open("/workouts/new?day=2026-12-16");
    expect(guard).toHaveBeenLastCalledWith(false);
    addPiece("2000");
    expect(guard).toHaveBeenLastCalledWith(true);
    save();
    await waitFor(() => expect(svc.createWorkout).toHaveBeenCalled());
    await waitFor(() => expect(guard).toHaveBeenLastCalledWith(false));
  });

  it("a database message shows under Save and keeps what was typed", async () => {
    svc.createWorkout.mockRejectedValue(new Error("Only coaches can set erg sessions."));
    await open("/workouts/new?day=2026-12-16");
    addPiece("2000");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Only coaches can set erg sessions.");
    expect(screen.getByLabelText("Title")).toHaveAttribute("placeholder", "1 × 2,000m");
    expect(screen.getByTestId("where")).toHaveTextContent("/workouts/new");
  });

  it("editing opens the saved values, saves with update and never creates again", async () => {
    svc.loadWorkout.mockResolvedValue({
      id: "w-1", clubId: "c-1", title: "4 × 500m", workoutDate: "2026-12-16", startTime: "06:30:00", description: "Bring water",
      zone: "UT1", testKey: null, audience: "squads", squadIds: ["s-1"], rowerIds: [],
      pieces: [{ kind: "distance", value: 500, reps: 4, restMs: null, rateMin: null, rateMax: null, splitMs: null }],
    });
    await open("/workouts/w-1/edit");
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-16");
    expect(screen.getByLabelText("Time")).toHaveValue("06:30");
    expect(screen.getByLabelText("Zone")).toHaveValue("UT1");
    expect(screen.getByLabelText("Notes for rowers")).toHaveValue("Bring water");
    expect(screen.getByRole("button", { name: "Senior men" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Saving changes doesn’t alert anyone again.")).toBeInTheDocument();
    type("Zone", "AT");
    save("Save");
    await waitFor(() => expect(svc.updateWorkout).toHaveBeenCalled());
    expect(svc.createWorkout).not.toHaveBeenCalled();
    expect(svc.updateWorkout.mock.calls[0][1]).toBe("w-1");
    expect(svc.updateWorkout.mock.calls[0][2]).toMatchObject({ title: "4 × 500m", zone: "AT", startTime: "06:30" });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/workouts/w-1"));
  });

  it("a failing read of the club’s tests does not block the editor", async () => {
    rowers.clubTests.mockRejectedValue(new Error("no club_tests"));
    await open("/workouts/new?day=2026-12-16");
    fireEvent.click(screen.getByRole("checkbox", { name: "Test day" }));
    expect(screen.getByRole("option", { name: "2k" })).toBeInTheDocument();
  });

  it("a load that fails shows Try again", async () => {
    svc.loadWorkout.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/workouts/:id/edit", element: <LandSessionEditor clubId="c-1" workoutId="w-1" /> }], { initialEntries: ["/workouts/w-1/edit"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    svc.loadWorkout.mockResolvedValue({ id: "w-1", clubId: "c-1", title: "Steady", workoutDate: "2026-12-16", startTime: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Title")).toHaveValue("Steady");
  });
});
