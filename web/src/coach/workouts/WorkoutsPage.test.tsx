import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachWorkout } from "../rules/calendarTypes";
import { VersionProvider } from "../version/VersionContext";
import { WorkoutsPage } from "./WorkoutsPage";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const cal = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const svc = vi.hoisted(() => ({
  clubWorkouts: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn(), deleteWorkout: vi.fn(), loadWorkout: vi.fn(), createWorkout: vi.fn(), updateWorkout: vi.fn(),
}));
vi.mock("./workoutService", async (importActual) => ({ ...(await importActual<typeof import("./workoutService")>()), ...svc }));

vi.mock("../predictions/rosterData", async (importActual) => ({
  ...(await importActual<typeof import("../predictions/rosterData")>()),
  loadRosterData: async () => ({ profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [] }),
}));

const now = new Date(2026, 11, 16, 9, 0);
const piece = { kind: "distance" as const, value: 500, reps: 4, restMs: null, rateMin: null, rateMax: null, splitMs: null };
const make = (id: string, title: string, day: string, startTime: string | null = null, extra: Partial<CoachWorkout> = {}): CoachWorkout =>
  ({ id, clubId: "c-1", title, workoutDate: day, startTime, zone: "UT2", pieces: [piece], audience: "club", ...extra });

const workouts = [
  make("w-up2", "Sunday long", "2026-12-20"),
  make("w-today", "Today’s steady", "2026-12-16", "06:30:00"),
  make("w-past1", "Last week", "2026-12-09", "06:30:00"),
  make("w-up1", "Friday 2k", "2026-12-18", "07:00:00", { testKey: "2k" }),
  make("w-past2", "Older", "2026-12-02"),
];

async function open(path = "/workouts") {
  const router = createMemoryRouter(
    [{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" now={now} /> }, { path: "/notepad", element: <div>Notepad page</div> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 2, name: "Today" });
  return router;
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  wide = true;
  cal.loadSquads.mockResolvedValue([]);
  cal.loadMembers.mockResolvedValue([{ id: "m1", displayName: "A" }, { id: "m2", displayName: "B" }]);
  svc.clubWorkouts.mockResolvedValue(workouts);
  svc.workoutAudiences.mockResolvedValue(new Map(workouts.map((w) => [w.id, new Set(["m1", "m2"])])));
  svc.linkedSessions.mockResolvedValue([]);
  svc.deleteWorkout.mockResolvedValue(undefined);
  svc.updateWorkout.mockResolvedValue(undefined);
  svc.createWorkout.mockResolvedValue("w-new");
  svc.loadWorkout.mockImplementation(async (_c: unknown, id: string) => workouts.find((w) => w.id === id));
});

const titles = (heading: string) => {
  const h = screen.getByRole("heading", { level: 2, name: heading });
  const cards: string[] = [];
  for (let el = h.parentElement?.nextElementSibling; el && !el.classList.contains("bt-section"); el = el.nextElementSibling) {
    cards.push(el.querySelector(".wk-card-title")?.textContent ?? "");
  }
  return cards;
};

describe("the Workouts page", () => {
  it("threeSections", async () => {
    await open();
    expect(titles("Today")).toEqual(["Today’s steady"]);
    expect(titles("Upcoming")).toEqual(["Friday 2k", "Sunday long"]);
    expect(titles("Past")).toEqual(["Last week", "Older"]);
  });

  it("shows when, the zone or Test, who it is for and how many have done it", async () => {
    svc.linkedSessions.mockResolvedValue([{
      userId: "m1", workoutId: "w-today",
      segments: Array.from({ length: 4 }, (_, i) => ({ sessionDate: "2026-12-16", position: i, label: "main", distanceM: 500, timeMs: 100_000, splitMs: 100_000, rate: 28, repDistanceM: null })),
    }]);
    await open();
    const today = screen.getByRole("link", { name: /Today’s steady/ });
    expect(within(today).getByText("Wed 16 Dec · 06:30")).toBeInTheDocument();
    expect(within(today).getByText("UT2")).toBeInTheDocument();
    expect(within(today).getByText("Whole club")).toBeInTheDocument();
    expect(within(today).getByText("1 of 2")).toBeInTheDocument();
    const friday = screen.getByRole("link", { name: /Friday 2k/ });
    expect(within(friday).getByText("Test")).toBeInTheDocument();
    expect(within(friday).getByText("0 of 2")).toBeInTheDocument();
  });

  it("Open notepad is on today's workout only, and Notebook sits under Past", async () => {
    await open();
    const links = within(document.querySelector(".wk-list") as HTMLElement).getAllByRole("link", { name: "Open notepad" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/notepad?workout=w-today");
    expect(screen.getByRole("link", { name: /Notebook/ })).toHaveAttribute("href", "/notepad/notebook");
  });

  it("New land session starts on today", async () => {
    await open();
    expect(screen.getByRole("link", { name: "New land session" })).toHaveAttribute("href", "/workouts/new?day=2026-12-16");
  });

  it("deleteAsksFirst", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete Last week" }));
    expect(svc.deleteWorkout).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Delete Last week?");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(svc.deleteWorkout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete Last week" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteWorkout).toHaveBeenCalledWith({ tag: "client" }, "w-past1"));
    await waitFor(() => expect(svc.clubWorkouts).toHaveBeenCalledTimes(2));
  });

  it("a delete the database refuses shows its message", async () => {
    svc.deleteWorkout.mockRejectedValue(new Error("Only the coach who set it can delete it."));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete Older" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the coach who set it can delete it.");
    expect(screen.getByRole("link", { name: /Older/ })).toBeInTheDocument();
  });

  it("a failed load shows Try again", async () => {
    svc.clubWorkouts.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" now={now} /> }], { initialEntries: ["/workouts"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load workouts. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Today" })).toBeInTheDocument();
  });

  it("says so when there are no workouts", async () => {
    svc.clubWorkouts.mockResolvedValue([]);
    svc.workoutAudiences.mockResolvedValue(new Map());
    const router = createMemoryRouter([{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" now={now} /> }], { initialEntries: ["/workouts"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText(/No workouts yet/)).toBeInTheDocument();
  });

  it("the editor opens beside the list on a wide window, and on its own when narrow", async () => {
    await open("/workouts/new?day=2026-12-16");
    expect(await screen.findByRole("heading", { name: "New land session" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Today" })).toBeInTheDocument();
  });

  it("a workout opens its results page with Edit", async () => {
    await open("/workouts/w-today");
    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/workouts/w-today/edit");
  });

  it("narrow: only the opened workout shows, with Back", async () => {
    wide = false;
    const router = createMemoryRouter([{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" now={now} /> }], { initialEntries: ["/workouts/w-today"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("link", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Upcoming" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Upcoming" })).toBeInTheDocument();
  });

  it("/workouts/w-1/edit inside the page opens that workout filled in, and Save updates it", async () => {
    const one = make("w-1", "4 × 500m", "2026-12-18", "07:00:00", { description: "Bring water", zone: "UT1" });
    workouts.push(one);
    svc.clubWorkouts.mockResolvedValue(workouts);
    await open("/workouts/w-1/edit");
    expect(await screen.findByRole("heading", { name: "Edit land session" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New land session" })).toBeNull();
    expect(await screen.findByDisplayValue("Bring water")).toBeInTheDocument();
    expect(screen.getByLabelText("Zone")).toHaveValue("UT1");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-18");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateWorkout).toHaveBeenCalledTimes(1));
    expect(svc.updateWorkout.mock.calls[0][1]).toBe("w-1");
    expect(svc.createWorkout).not.toHaveBeenCalled();
    workouts.pop();
  });

  it("/workouts/w-1 inside the page shows that workout, not the editor", async () => {
    await open("/workouts/w-today");
    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/workouts/w-today/edit");
    expect(svc.loadWorkout).toHaveBeenCalledWith({ tag: "client" }, "w-today");
    expect(screen.queryByRole("heading", { name: "Edit land session" })).toBeNull();
  });

  it("sectionsMoveOnAtMidnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2026, 11, 16, 23, 59));
      const router = createMemoryRouter([{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" /> }], { initialEntries: ["/workouts"] });
      render(<RouterProvider router={router} />);
      expect(await screen.findByRole("heading", { level: 2, name: "Today" })).toBeInTheDocument();
      expect(titles("Today")).toEqual(["Today’s steady"]);
      vi.setSystemTime(new Date(2026, 11, 17, 0, 1));
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() => expect(screen.queryByRole("heading", { level: 2, name: "Today" })).toBeNull());
      expect(titles("Past")).toContain("Today’s steady");
      expect(within(document.querySelector(".wk-list") as HTMLElement).queryByRole("link", { name: "Open notepad" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the Workouts page in the new version", () => {
  async function openIn(version: "old" | "new", path = "/workouts") {
    localStorage.setItem("rp.coach.version", version);
    const router = createMemoryRouter(
      [{ path: "/workouts/*", element: <VersionProvider><WorkoutsPage clubId="c-1" now={now} /></VersionProvider> }],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { level: 2, name: "Today" });
  }
  afterEach(() => localStorage.clear());

  it("pageHasOnePrimaryAction", async () => {
    await openIn("new");
    const primary = (document.querySelector(".bt-head-row") as HTMLElement).querySelectorAll(".d-primary");
    expect(primary).toHaveLength(1);
    expect(primary[0]).toHaveTextContent("New land session");
    expect(primary[0]).toHaveAttribute("href", "/workouts/new?day=2026-12-16");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(1);
  });

  it("theEditorBesideTheListIsADenseSubPageWithAQuietSave", async () => {
    await openIn("new", "/workouts/w-today/edit");
    await screen.findByLabelText("Date");
    expect(document.querySelector(".coach-split-detail .pe-page")).toHaveClass("d-sub-page");
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass("d-primary");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(1);
  });

  it("theOldVersionHasNoPrimaryActionAndNoSubPageClass", async () => {
    await openIn("old", "/workouts/w-today/edit");
    await screen.findByLabelText("Date");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".d-sub-page")).toBeNull();
    expect(screen.getByRole("link", { name: "New land session" })).toHaveClass("cal-pill-button");
  });
});
