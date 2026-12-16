import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { TakeOff, type TakeOffTarget } from "./TakeOff";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ cancelPractice: vi.fn(), deleteEvent: vi.fn(), lastInSeries: vi.fn(), deleteWorkout: vi.fn(), deleteWaterSession: vi.fn() }));
vi.mock("./calendarService", () => svc);
vi.mock("../workouts/workoutService", () => svc);
vi.mock("../boats/boatService", () => svc);

const gone = vi.fn();
const show = (target: TakeOffTarget) => render(<TakeOff target={target} now={at(2026, 12, 4, 12)} onDone={gone} />);
const practice = { kind: "practice", id: "p", startsAt: at(2026, 12, 14, 6, 30), seriesId: null, rowers: 3, hasBoats: false, hasErgs: false } as const;

beforeEach(() => {
  for (const f of [...Object.values(svc), gone]) f.mockReset().mockResolvedValue(undefined);
});

it("keepItChangesNothing", async () => {
  show(practice);
  fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
  fireEvent.click(await screen.findByRole("button", { name: "Keep it" }));
  expect(svc.cancelPractice).not.toHaveBeenCalled();
});

it("aWeeklySessionAsksWhichAndCountsThem", async () => {
  svc.lastInSeries.mockResolvedValue({ startsAt: at(2026, 12, 28, 6, 30) });
  show({ ...practice, seriesId: "s" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("Cancels 3 sessions · notifies 3 rowers");
  fireEvent.click(within(dialog).getByRole("button", { name: "This and the rest of the series" }));
  await waitFor(() => expect(gone).toHaveBeenCalled());
  expect(svc.cancelPractice).toHaveBeenCalledWith({ tag: "client" }, "p", true);
});

it.each([
  [{ kind: "race", id: "e", title: "Head" }, "Delete race", "deleteEvent"],
  [{ kind: "erg", id: "e", title: "4 × 500m", asksUntil: null }, "Delete erg session", "deleteWorkout"],
  [{ kind: "outing", id: "e" }, "Delete outing", "deleteWaterSession"],
] as const)("deletes %o", async (target, label, fn) => {
  show(target);
  fireEvent.click(screen.getByRole("button", { name: label }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(gone).toHaveBeenCalled());
  expect(svc[fn]).toHaveBeenCalledWith({ tag: "client" }, "e");
});

it("aFailureSaysSoAndStays", async () => {
  svc.cancelPractice.mockRejectedValue(new Error("Offline"));
  show(practice);
  fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel session" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t cancel the session. Offline");
  expect(gone).not.toHaveBeenCalled();
});
