import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { fee } from "../go/testFees";
import type { WeekExtras } from "../go/weekExtras";
import { WeekScreen } from "./WeekScreen";

vi.mock("../lib/supabase", () => ({ getSupabase: () => ({}) }));
const soon = new Date(Date.now() + 2 * 86400000);
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
vi.mock("./weekService", () => ({
  load: async () => ({
    from: new Date(soon.getFullYear(), soon.getMonth(), soon.getDate()),
    to: new Date(soon.getFullYear(), soon.getMonth(), soon.getDate() + 1),
    practices: [],
    events: [{ id: "e1", name: "Head of the Cam", firstDay: day(soon), lastDay: day(soon), place: null, note: null, asksAvailability: true, isRace: true }],
    myAnswers: {},
    myEventAnswers: {},
  }),
  respond: vi.fn(),
  respondEvent: vi.fn(),
  checkIn: vi.fn(),
  MovedError: class MovedError extends Error {},
}));
const saysPaid = vi.fn().mockResolvedValue(undefined);
vi.mock("../go/feeService", () => ({ saysPaid: (...a: unknown[]) => saysPaid(...a), answerSignup: vi.fn() }));
let extras: WeekExtras | null = null;
const loadWeekExtras = vi.fn(async () => extras);
vi.mock("../go/weekExtras", () => ({ loadWeekExtras: () => loadWeekExtras() }));

const full: WeekExtras = {
  me: { id: "u1", clubId: "c1", category: "novice", isRower: true },
  available: true,
  water: { flag: "amber", note: "crews of 8 and 4 only" },
  toDo: [{ kind: "owe", fee: fee(), amount: "£120", overdue: true, line: "Was due Fri 11 Dec" }, { kind: "contact" }],
  club: {
    roles: [{ id: "r1", title: "Welfare officer", person: "Kim Lee", duty: "welfare" }, { id: "r2", title: "Safety officer", person: "Max Nye", duty: "safety" }],
    documents: [{ id: "d1", title: "Rules", kind: "link", url: "https://x.org", body: null }],
    fleet: [{ id: "b1", kind: "boat", name: "Yare", boatType: "8+", out: false }],
  },
};

it("theWeekShowsTheWaterFlagToDoAndYourClubAsDrawn", async () => {
  extras = full;
  render(<WeekScreen isCoach={false} clubName="Riverside BC" />);
  expect(await screen.findByText("Water: Amber · crews of 8 and 4 only")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "To do · 2" })).toBeInTheDocument();
  const club = (await screen.findByRole("heading", { name: "Your club" })).parentElement as HTMLElement;
  expect(within(club).getByText("Kim Lee")).toBeInTheDocument();
  expect(within(club).getByText("Max Nye")).toBeInTheDocument();
  expect(within(club).getByRole("link", { name: /Documents/ })).toHaveTextContent("1");
  expect(within(club).getByRole("link", { name: /Report damage to a boat/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Getting there and before you race" })).toHaveAttribute("href", expect.stringMatching(/\/race\/e1$/));
});

it("iHavePaidTellsTheTreasurerAndReadsAgain", async () => {
  extras = full;
  render(<WeekScreen isCoach={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "I’ve paid" }));
  fireEvent.click(screen.getByRole("button", { name: "I’ve paid" }));
  await waitFor(() => expect(saysPaid).toHaveBeenCalledWith({}, "f1", ""));
  expect(await screen.findByText("Thanks. Your treasurer will check it and mark it paid.")).toBeInTheDocument();
  expect(loadWeekExtras.mock.calls.length).toBeGreaterThanOrEqual(2);
});

it("beforeTheMigrationTheWeekIsAsItWas", async () => {
  extras = null;
  render(<WeekScreen isCoach={false} />);
  expect(await screen.findByText("Head of the Cam")).toBeInTheDocument();
  expect(screen.queryByText(/To do/)).toBeNull();
  expect(screen.queryByText(/Water:/)).toBeNull();
  expect(screen.queryByRole("link", { name: "Getting there and before you race" })).toBeNull();
});
