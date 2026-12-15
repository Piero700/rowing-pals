import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import type { WeekData } from "./buildWeek";
import { WeekScreen } from "./WeekScreen";

vi.mock("../lib/supabase", () => ({ getSupabase: () => ({}) }));
const load = vi.fn();
const respond = vi.fn();
vi.mock("./weekService", () => ({
  load: (...args: unknown[]) => load(...args),
  respond: (...args: unknown[]) => respond(...args),
  MovedError: class MovedError extends Error {},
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

const full = (over: Partial<WeekData> = {}): WeekData => ({ ...week("Outing"), keepsNotes: true, ...over });
const answered = (answer: "going" | "cant", reason: string | null = null) => ({ Outing: { answer, reason, checkedInAt: null } });

test("Available is one click, then a note can be added, changed and is sent with the answer", async () => {
  respond.mockReset().mockResolvedValue(undefined);
  load.mockResolvedValueOnce(full()).mockResolvedValueOnce(full({ myAnswers: answered("going") })).mockResolvedValue(full({ myAnswers: answered("going", "First hour") }));
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Available" }));
  expect(respond).toHaveBeenLastCalledWith({}, "Outing", "going", undefined, expect.any(Date));
  fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
  expect(screen.getByText("Only coaches see this.")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Note (optional)" }), { target: { value: "First hour" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(respond).toHaveBeenLastCalledWith({}, "Outing", "going", "First hour", expect.any(Date));
  expect(await screen.findByText("“First hour”")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit note" })).toBeInTheDocument();
});

test("no note is offered for Can’t, or before the database keeps them", async () => {
  load.mockResolvedValue(full({ myAnswers: answered("cant", "Ill") }));
  const first = render(<WeekScreen isCoach={false} />);
  await screen.findByText("Outing");
  expect(screen.queryByRole("button", { name: /note/ })).not.toBeInTheDocument();
  first.unmount();
  load.mockResolvedValue(full({ myAnswers: answered("going"), keepsNotes: false }));
  render(<WeekScreen isCoach={false} />);
  await screen.findByText("Outing");
  expect(screen.queryByRole("button", { name: /note/ })).not.toBeInTheDocument();
});

test("who is coming: the numbers, and the names on a click", async () => {
  load.mockResolvedValue(full({ coming: { Outing: { going: 3, cant: 1, names: ["Jack", "Tom"] } } }));
  render(<WeekScreen isCoach={false} />);
  const line = await screen.findByRole("button", { name: "3 coming · 1 can’t" });
  expect(screen.getByText("Jack, Tom and 1 more")).not.toBeVisible();
  fireEvent.click(line);
  expect(screen.getByText("Jack, Tom and 1 more")).toBeVisible();
});

test("the newest announcement shows, opens to be read, and the rest are behind “1 more”", async () => {
  const notice = (id: string, message: string | null) => ({ id, heading: id, message, postedAt: new Date() });
  load.mockResolvedValue(full({ practices: [], announcements: [notice("River closed", "Meet at the gym."), notice("Kit orders", null)] }));
  render(<WeekScreen isCoach={false} />);
  const newest = await screen.findByRole("button", { name: /River closed/ });
  expect(newest).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(newest);
  expect(newest).toHaveAttribute("aria-expanded", "true");
  expect(screen.queryByText("Kit orders")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "1 more" }));
  expect(screen.getByText("Kit orders")).toBeInTheDocument();
  expect(screen.getByText("Nothing scheduled.")).toBeInTheDocument();
});

test("a race weeks ahead is under Coming up with its date, and can be answered", async () => {
  const bucs = { id: "bucs", name: "BUCS Head", firstDay: "2027-01-23", lastDay: "2027-01-23", place: "Boston", note: null, asksAvailability: true };
  load.mockResolvedValue(full({ practices: [], comingUp: [bucs], myEventAnswers: { bucs: { answer: "yes", reason: null } } }));
  render(<WeekScreen isCoach={false} />);
  expect(await screen.findByText("Coming up")).toBeInTheDocument();
  expect(screen.getByText("Sat 23 Jan · Boston")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Add a note" })).toBeInTheDocument();
});

test("a note that can’t be saved stays in its box to try again", async () => {
  respond.mockReset().mockRejectedValue({ code: "57014", message: "timeout" });
  load.mockResolvedValue(full({ myAnswers: answered("going") }));
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
  const box = screen.getByRole("textbox", { name: "Note (optional)" });
  expect(box).toHaveFocus();
  fireEvent.change(box, { target: { value: "First hour" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn’t save that. Try again.")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("First hour");
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Note (optional)" }), { key: "Escape" });
  expect(screen.getByRole("button", { name: "Add a note" })).toHaveFocus();
});

test("only one box is open at a time", async () => {
  load.mockResolvedValue(full({ myAnswers: answered("going") }));
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
  fireEvent.click(screen.getByRole("button", { name: "Can’t" }));
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  expect(screen.getByRole("textbox", { name: "Reason (optional)" })).toBeInTheDocument();
});

test("a save that ends after a change of week leaves the week on show", async () => {
  let finish = () => {};
  respond.mockReset().mockImplementation(() => new Promise<void>((done) => (finish = done)));
  load.mockReset().mockImplementation(async (_c: unknown, which: string) => week(which === "next" ? "Next one" : "This one"));
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Available" }));
  fireEvent.click(screen.getByRole("tab", { name: "Next week" }));
  await screen.findByText("Next one");
  await act(async () => finish());
  expect(screen.getByText("Next one")).toBeInTheDocument();
  expect(screen.queryByText("This one")).not.toBeInTheDocument();
});

test("an answer for a session that has moved to another day isn’t kept, and says so", async () => {
  const { MovedError } = await import("./weekService");
  respond.mockReset().mockRejectedValue(new MovedError());
  load.mockReset().mockResolvedValue(week("A session"));
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Available" }));
  expect(await screen.findByText(/^A session has changed since you answered/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Available" })).toHaveAttribute("aria-pressed", "false");
  expect(load).toHaveBeenCalledTimes(2);
});

test("sending the other answers kept offline leaves the message about the one that moved", async () => {
  const { MovedError } = await import("./weekService");
  const two = week("One");
  load.mockReset().mockResolvedValue({ ...two, practices: [two.practices[0], { ...two.practices[0], id: "Two", title: "Two" }] });
  respond.mockReset().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockRejectedValueOnce(new MovedError()).mockResolvedValue(undefined);
  render(<WeekScreen isCoach={false} />);
  for (const i of [0, 1]) {
    fireEvent.click((await screen.findAllByRole("button", { name: "Available" }))[i]);
    await waitFor(() => expect(screen.getAllByText(/^You’re offline/)).toHaveLength(i + 1));
  }
  await act(async () => void window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(respond).toHaveBeenCalledTimes(4));
  expect(screen.getByText(/^A session has changed since you answered/)).toBeInTheDocument();
});
