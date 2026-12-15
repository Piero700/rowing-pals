// Leaving the notepad with a real data router: the page and scores save first, then the app moves on.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import { NotepadPage } from "./NotepadPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const wk = vi.hoisted(() => ({ loadWorkout: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn() }));
vi.mock("../workouts/workoutService", () => wk);
const cal = vi.hoisted(() => ({ loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const svc = vi.hoisted(() => ({
  loadNotepad: vi.fn(), loadScores: vi.fn(), loadPostedSplits: vi.fn(), savePage: vi.fn(), saveScore: vi.fn(), deleteScore: vi.fn(),
}));
vi.mock("./notepadService", () => svc);

const piece: WorkoutPiece = { kind: "distance", value: 500, reps: 3, restMs: 120_000, rateMin: 26, rateMax: 28, splitMs: null };
const workout: CoachWorkout = {
  id: "w1", clubId: "c1", title: "3 × 500m", workoutDate: "2026-12-14", startTime: "06:30:00", zone: "AT", pieces: [piece], audience: "club",
};
const member = (id: string, displayName: string) => ({ id, displayName, side: null, gender: null, category: null });

function open() {
  const router = createMemoryRouter([
    { path: "/notepad", element: <NotepadPage workoutId="w1" clubId="c1" /> },
    { path: "/workouts", element: <p>Erg sessions list</p> },
  ], { initialEntries: ["/notepad?workout=w1"] });
  render(<RouterProvider router={router} />);
  return router;
}

/** A promise the test settles by hand. */
function later() {
  let settle: (ok: boolean) => void = () => {};
  const promise = new Promise<undefined>((resolve, reject) => {
    settle = (ok) => (ok ? resolve(undefined) : reject(new Error("Only your club’s coaches can use the notepad.")));
  });
  return { promise, settle };
}

beforeEach(() => {
  for (const f of [...Object.values(wk), ...Object.values(cal), ...Object.values(svc)]) f.mockReset();
  wk.loadWorkout.mockResolvedValue(workout);
  wk.workoutAudiences.mockResolvedValue(new Map([["w1", new Set(["ann", "ben"])]]));
  wk.linkedSessions.mockResolvedValue([]);
  cal.loadMembers.mockResolvedValue([member("ann", "Ann Archer"), member("ben", "Ben Brook")]);
  cal.loadSquads.mockResolvedValue([]);
  svc.loadNotepad.mockResolvedValue(null);
  svc.loadScores.mockResolvedValue([]);
  svc.loadPostedSplits.mockResolvedValue(new Map());
  svc.savePage.mockResolvedValue(undefined);
  svc.saveScore.mockResolvedValue(undefined);
  svc.deleteScore.mockResolvedValue(undefined);
});

describe("leaving the notepad", () => {
  it("navigating away mid-debounce saves the page first, then leaves, without asking", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const saving = later();
    svc.savePage.mockReturnValue(saving.promise);
    const router = open();
    await screen.findByText("Scores");
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Rates high." } });
    fireEvent.click(screen.getByRole("link", { name: "‹ Sessions & results" }));
    await waitFor(() => expect(svc.savePage).toHaveBeenCalledTimes(1));
    expect(svc.savePage.mock.calls[0][3]).toBe("Rates high.");
    expect(router.state.location.pathname).toBe("/notepad");
    saving.settle(true);
    expect(await screen.findByText("Erg sessions list")).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("a failed save on leave asks Leave anyway?: Cancel stays with the message, OK goes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    svc.savePage.mockRejectedValue(new Error("Only your club’s coaches can use the notepad."));
    const router = open();
    await screen.findByText("Scores");
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Rates high." } });
    fireEvent.click(screen.getByRole("link", { name: "‹ Sessions & results" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Couldn’t save: Only your club’s coaches can use the notepad. Leave anyway?"));
    expect(await screen.findByText("Only your club’s coaches can use the notepad.")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/notepad");
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Rates high.");
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("link", { name: "‹ Sessions & results" }));
    expect(await screen.findByText("Erg sessions list")).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(2);
    confirm.mockRestore();
  });

  it("a score save in flight is waited for before leaving", async () => {
    const saving = later();
    svc.saveScore.mockReturnValue(saving.promise);
    const router = open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    fireEvent.change(within(bar).getByRole("textbox", { name: "Split" }), { target: { value: "144.6" } });
    fireEvent.submit(bar);
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("link", { name: "‹ Sessions & results" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe("/notepad");
    saving.settle(true);
    expect(await screen.findByText("Erg sessions list")).toBeInTheDocument();
    expect(svc.savePage).not.toHaveBeenCalled();
  });

  it("a score that’s typed and not saved with Next asks before leaving", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Split" }), { target: { value: "144" } });
    fireEvent.click(screen.getByRole("link", { name: "‹ Sessions & results" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Leave without saving?"));
    expect(router.state.location.pathname).toBe("/notepad");
    confirm.mockRestore();
  });

  it("a reload keeps a score whose save is still on its way", async () => {
    const saving = later();
    svc.saveScore.mockReturnValue(saving.promise);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    fireEvent.change(within(bar).getByRole("textbox", { name: "Split" }), { target: { value: "144.6" } });
    fireEvent.submit(bar);
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledTimes(1));
    svc.loadScores.mockClear();
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(svc.loadScores).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole("button", { name: "Ann Archer, piece 1: 1:44.6" })).toBeInTheDocument();
    saving.settle(true);
  });
});
