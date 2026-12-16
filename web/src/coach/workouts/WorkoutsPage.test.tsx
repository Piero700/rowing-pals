import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Practice } from "../rules/calendarTypes";
import { deltaText } from "../rules/notebookRules";
import { members, piece, rosterData, runner, score, seg, test2k, workout } from "./resultsFixtures";
import { WorkoutsPage } from "./WorkoutsPage";

vi.mock("../shell/useWide", () => ({ useWide: () => true }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const cal = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMembers: vi.fn(), loadGymSessions: vi.fn(), coachesNotRowing: vi.fn() }));
vi.mock("../calendar/calendarService", async (actual) => ({ ...(await actual<object>()), ...cal }));
const wk = vi.hoisted(() => ({ clubWorkouts: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn(), loadWorkout: vi.fn(), saveErgSession: vi.fn() }));
vi.mock("./workoutService", async (actual) => ({ ...(await actual<object>()), ...wk }));
const pad = vi.hoisted(() => ({ loadNotepads: vi.fn(), loadScoresFor: vi.fn() }));
vi.mock("../notepad/notepadService", () => pad);
const notes = vi.hoisted(() => ({ noteWriters: vi.fn() }));
vi.mock("../session/sessionService", async (actual) => ({ ...(await actual<object>()), ...notes }));
vi.mock("../predictions/rosterData", async (actual) => ({ ...(await actual<object>()), loadRosterData: async () => rosterData() }));

const now = new Date(2026, 11, 16, 9, 0);
const workouts = [
  workout({ id: "soon", title: "Friday 2k", workoutDate: "2026-12-18", testKey: "2k", pieces: [] }),
  workout({ id: "today", title: "Today’s steady", workoutDate: "2026-12-16", practiceId: "p-9" }),
  workout({ id: "w1" }),
  test2k({ id: "test", workoutDate: "2026-12-07" }),
];
const gym = { id: "g1", clubId: "c-1", title: "Weights", startsAt: new Date(2026, 11, 15, 18, 0), kind: "weights", squadIds: ["sq-m"], cancelled: false } as unknown as Practice;

async function open(path = "/workouts") {
  const router = createMemoryRouter(
    [{ path: "/workouts/*", element: <WorkoutsPage clubId="c-1" now={now} runner={runner} /> }, { path: "*", element: <p>Elsewhere</p> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
const rows = (name: string) => within(screen.getByRole("table", { name })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => [...row.querySelectorAll("td")].map((c) => c.textContent);
const titles = (name: string) => rows(name).map((r) => within(r).getByRole("link").textContent);

beforeEach(() => {
  for (const f of [cal, wk, pad, notes].flatMap((m) => Object.values(m))) f.mockReset();
  cal.loadSquads.mockResolvedValue([{ id: "sq-m", name: "Senior men", memberIds: ["ben"] }, { id: "sq-w", name: "Senior women", memberIds: ["ann"] }]);
  cal.loadMembers.mockResolvedValue(members());
  cal.loadGymSessions.mockResolvedValue([gym]);
  cal.coachesNotRowing.mockResolvedValue(new Set());
  wk.clubWorkouts.mockResolvedValue(workouts);
  wk.workoutAudiences.mockResolvedValue(new Map(workouts.map((w) => [w.id, new Set(w.id === "test" ? ["ann"] : ["ann", "ben"])])));
  wk.linkedSessions.mockResolvedValue([{ userId: "ann", workoutId: "w1", segments: [0, 1, 2, 3].map((i) => seg(i, 101_000)) }]);
  pad.loadNotepads.mockResolvedValue([{ workoutId: "today", clubId: "c-1", blocks: [], notes: "", rowerOrder: ["ben"], updatedBy: "zed" }]);
  pad.loadScoresFor.mockResolvedValue([
    score({ workoutId: "w1", userId: "ben", splitMs: 105_000, updatedBy: "cat" }),
    score({ workoutId: "test", userId: "ann", splitMs: 97_000, timeMs: 388_000, updatedBy: "dan" }),
  ]);
  notes.noteWriters.mockResolvedValue(new Map([["g1", "dan"]]));
});

describe("Sessions & results", () => {
  it("Coming up soonest first, Past newest first, gym sessions among them", async () => {
    await open();
    await screen.findByRole("table", { name: "Past" });
    expect(titles("Coming up")).toEqual(["Today’s steady", "Friday 2k"]);
    expect(titles("Past")).toEqual(["Weights", "4 × 500m", "2k test"]);
    expect(within(rows("Past")[0]).getByRole("link")).toHaveAttribute("href", "/session/g1");
    expect(within(rows("Past")[1]).getByRole("link")).toHaveAttribute("href", "/session/erg/w1?tab=results");
    expect(within(rows("Coming up")[0]).getByRole("link")).toHaveAttribute("href", "/session/p-9?tab=results");
  });

  it("a coach who doesn't row isn't counted or offered, and unread notes don't empty the list", async () => {
    cal.coachesNotRowing.mockResolvedValue(new Set(["ben", "cat"]));
    notes.noteWriters.mockRejectedValue(new Error("no such table"));
    wk.linkedSessions.mockResolvedValue([{ userId: "ann", workoutId: "w1", segments: [0, 1, 2, 3].map((i) => seg(i, 101_000)) }]);
    pad.loadScoresFor.mockResolvedValue([]);
    await open();
    await screen.findByRole("table", { name: "Past" });
    expect(cells(rows("Past")[1])[1]).toBe("1 of 1");
    expect(titles("Past")[0]).toBe("Weights");
  });

  it("who it's for, how many are done, the squad's average, against target and who noted it", async () => {
    await open();
    await screen.findByRole("table", { name: "Past" });
    // Ann 1:41.0 throughout, Ben 1:45.0 once: each rower's average counts once.
    await waitFor(() => expect(cells(rows("Past")[1])).toEqual(["Whole club", "1 of 2", "1:43.0", deltaText(103_000 - 102_000), "Cat Cole"]));
    expect(cells(rows("Past")[0])).toEqual(["Senior men", "–", "–", "–", "Dan Dale"]);
    // A test is its time, with no target.
    expect(cells(rows("Past")[2])).toEqual(["Whole club", "1 of 1", "6:28.0", "–", "Dan Dale"]);
    // Putting the ergs in order isn't noting anything.
    expect(cells(rows("Coming up")[0]).at(-1)).toBe("–");
  });

  it("a rower chosen shows their own numbers and their sessions only", async () => {
    await open("/workouts?rower=ben");
    await screen.findByRole("table", { name: "Past" });
    expect(titles("Past")).toEqual(["Weights", "4 × 500m"]);
    await waitFor(() => expect(cells(rows("Past")[1])).toEqual(["1:45.0", deltaText(105_000 - 102_000), "1:45.0 · – · – · –", "Cat Cole"]));
    const stats = screen.getByRole("group", { name: "Ben Brook’s sessions" });
    expect(stats).toHaveTextContent("fastest piece");
    expect(stats).toHaveTextContent("1:45.0");
  });

  it("the filters go in the address, and a squad's average is its own", async () => {
    const router = await open();
    fireEvent.click(await screen.findByRole("button", { name: "Squad: All" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Senior women" }));
    expect(router.state.location.search).toBe("?squad=sq-w");
    expect(titles("Past")).toEqual(["4 × 500m", "2k test"]);
    expect(cells(rows("Past")[0])[2]).toBe("1:41.0");
    fireEvent.click(screen.getByRole("button", { name: "Clear squad" }));
    expect(router.state.location.search).toBe("");
  });

  it("a rower in the address who has left reads as everyone", async () => {
    await open("/workouts?rower=gone");
    expect(await screen.findByRole("button", { name: "Rower: All" })).toBeInTheDocument();
    expect(titles("Past")).toHaveLength(3);
  });

  it("shows fifty past sessions, then more", async () => {
    wk.clubWorkouts.mockResolvedValue(Array.from({ length: 60 }, (_, i) => workout({ id: `w-${i}`, workoutDate: `2026-${String(1 + (i % 11)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, pieces: [piece()] })));
    cal.loadGymSessions.mockResolvedValue([]);
    await open();
    await screen.findByRole("table", { name: "Past" });
    expect(rows("Past")).toHaveLength(50);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(rows("Past")).toHaveLength(60);
  });

  it("says so when there are none, and when a read fails", async () => {
    wk.clubWorkouts.mockRejectedValueOnce(new Error("offline"));
    cal.loadGymSessions.mockResolvedValue([]);
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    wk.clubWorkouts.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No erg or gym sessions yet/)).toBeInTheDocument();
  });

  it("New erg session is the one filled button and starts on today", async () => {
    await open();
    await screen.findByRole("table", { name: "Past" });
    const primary = document.querySelectorAll(".d-primary");
    expect([...primary].map((p) => [p.textContent, p.getAttribute("href")])).toEqual([["New erg session", "/workouts/new?day=2026-12-16"]]);
  });

  it("the editor opens beside the list, filled in, and Save updates it", async () => {
    wk.loadWorkout.mockResolvedValue(workout({ description: "Bring water" }));
    wk.saveErgSession.mockResolvedValue("w1");
    await open("/workouts/w1/edit");
    expect(await screen.findByDisplayValue("Bring water")).toBeInTheDocument();
    await screen.findByRole("table", { name: "Past" });
    expect(document.querySelector(".sl-row-open")).toHaveTextContent("4 × 500m");
    expect(document.querySelector(".coach-split-detail .pe-page")).toHaveClass("d-sub-page");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(wk.saveErgSession).toHaveBeenCalledTimes(1));
    expect(wk.saveErgSession.mock.calls[0][1]).toBe("w1");
  });

  it("an erg session's old address opens its results", async () => {
    const router = await open("/workouts/w1");
    expect(await screen.findByText("Elsewhere")).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe("/session/erg/w1?tab=results");
  });
});
