import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import type { WeekData } from "./buildWeek";
import { WeekScreen } from "./WeekScreen";

vi.mock("../lib/supabase", () => ({ getSupabase: () => ({}) }));
const load = vi.fn();
const respond = vi.fn();
vi.mock("./weekService", () => ({
  load: (...args: unknown[]) => load(...args),
  respond: (...args: unknown[]) => respond(...args),
  respondEvent: vi.fn(),
  checkIn: vi.fn(),
}));

const soon = new Date(Date.now() + 2 * 86400000);
const week = (title: string): WeekData => ({
  from: new Date(soon.getFullYear(), soon.getMonth(), soon.getDate()),
  to: new Date(soon.getFullYear(), soon.getMonth(), soon.getDate() + 1),
  practices: [{ id: title, title, place: null, startsAt: soon, endsAt: new Date(soon.getTime() + 3600000), cancelled: false }],
  events: [],
  myAnswers: {},
  myEventAnswers: {},
});

test("a slow earlier load can’t overwrite the week picked after it", async () => {
  let finishThis: (w: WeekData) => void = () => {};
  load.mockImplementation((_c: unknown, which: string) =>
    which === "this" ? new Promise<WeekData>((r) => (finishThis = r)) : Promise.resolve(week("Next week session")),
  );
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(screen.getByRole("tab", { name: "Next week" }));
  expect(await screen.findByText("Next week session")).toBeInTheDocument();
  await act(async () => finishThis(week("This week session")));
  expect(screen.queryByText("This week session")).not.toBeInTheDocument();
  expect(screen.getByText("Next week session")).toBeInTheDocument();
});

test("an expired session goes to sign in instead of showing an error", async () => {
  load.mockRejectedValue({ status: 401, message: "JWT expired" });
  const onSessionExpired = vi.fn();
  render(<WeekScreen isCoach={false} onSessionExpired={onSessionExpired} />);
  await act(async () => {});
  expect(onSessionExpired).toHaveBeenCalled();
  expect(screen.queryByText(/Couldn’t load your week/)).not.toBeInTheDocument();
});

test("a week with only an erg session and an outing shows them instead of Nothing scheduled", async () => {
  const day = new Date(soon.getFullYear(), soon.getMonth(), soon.getDate());
  const pad = (n: number) => String(n).padStart(2, "0");
  load.mockResolvedValue({
    ...week("unused"),
    practices: [],
    workouts: [{ id: "w", title: "2k test", day: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`, startsAt: null }],
    water: [{ id: "s", title: "Evening outing", startsAt: soon, endsAt: new Date(soon.getTime() + 3600000), practiceId: null, detail: "You’re at stroke in M1 four" }],
  });
  render(<WeekScreen isCoach={false} />);
  expect(await screen.findByText("Erg session: 2k test")).toBeInTheDocument();
  expect(screen.getByText("From your coach")).toBeInTheDocument();
  expect(screen.getByText("Evening outing")).toBeInTheDocument();
  expect(screen.getByText("You’re at stroke in M1 four")).toBeInTheDocument();
  expect(screen.queryByText("Nothing scheduled.")).not.toBeInTheDocument();
});

test("coachSeesCoachToolsLink", async () => {
  load.mockResolvedValue(week("A session"));
  render(<WeekScreen isCoach />);
  const link = screen.getByRole("link", { name: "Coach tools" });
  expect(link).toHaveAttribute("href", "/coach/");
  expect(screen.queryByText(/Coach tools are in the iPhone app/)).not.toBeInTheDocument();
  await screen.findByText("A session");
});

test("a rower does not see the Coach tools link", async () => {
  load.mockResolvedValue(week("A session"));
  render(<WeekScreen isCoach={false} />);
  await screen.findByText("A session");
  expect(screen.queryByRole("link", { name: "Coach tools" })).not.toBeInTheDocument();
});

test("an answer given offline stays on screen and is sent when back online", async () => {
  load.mockResolvedValue(week("A session"));
  respond.mockReset().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(undefined);
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Available" }));
  expect(await screen.findByText(/^You’re offline\./)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Available" })).toHaveAttribute("aria-pressed", "true");
  await act(async () => void window.dispatchEvent(new Event("online")));
  expect(respond).toHaveBeenCalledTimes(2);
  expect(respond.mock.calls[1].slice(1, 3)).toEqual(["A session", "going"]);
  expect(screen.queryByText(/^You’re offline\./)).not.toBeInTheDocument();
});

test("an answer the database refuses is not kept", async () => {
  load.mockResolvedValue(week("A session"));
  respond.mockReset().mockRejectedValue({ code: "P0001", message: "That practice isn't for you." });
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Available" }));
  expect(await screen.findByText("That practice isn't for you.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Available" })).toHaveAttribute("aria-pressed", "false");
  await act(async () => void window.dispatchEvent(new Event("online")));
  expect(respond).toHaveBeenCalledTimes(1);
});

test("a session that has started takes no answer and says why", async () => {
  const start = new Date(Date.now() - 60_000);
  const data = week("A session");
  load.mockResolvedValue({ ...data, from: new Date(start.getFullYear(), start.getMonth(), start.getDate()), practices: [{ ...data.practices[0], startsAt: start, endsAt: new Date(Date.now() + 3600000) }] });
  render(<WeekScreen isCoach={false} />);
  expect(await screen.findByRole("button", { name: "Available" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Can’t" })).toBeDisabled();
  expect(screen.getByText("This session has started: your answer can’t change now.")).toBeInTheDocument();
});
