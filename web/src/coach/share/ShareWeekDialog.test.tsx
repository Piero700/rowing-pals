import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CalendarEvent } from "../calendar/calendarTypes";
import type { CoachWorkout } from "../rules/calendarTypes";
import { at, practice, uuid, water } from "../rules/testFixtures";
import { ShareWeekCard } from "./ShareWeekCard";
import { ShareWeekDialog } from "./ShareWeekDialog";
import type { ShareWeekData } from "./shareWeekData";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadShareWeeks = vi.fn();
vi.mock("./shareWeekData", () => ({ loadShareWeeks: (...a: unknown[]) => loadShareWeeks(...a) }));
const svgToPng = vi.fn();
vi.mock("./sharePicture", async (importActual) => ({ ...(await importActual<typeof import("./sharePicture")>()), svgToPng: (...a: unknown[]) => svgToPng(...a) }));

// Wednesday 25 November 2026: this week is Monday 23 to Sunday 29 Nov.
const NOW = at(2026, 11, 25, 12);
const png = new Blob(["png"], { type: "image/png" });
const novice = uuid();

const land: CoachWorkout = { id: uuid(), clubId: "c", title: "Steady", workoutDate: "2026-11-24", startTime: "06:30:00", pieces: [{ kind: "distance", value: 2000, reps: 3, restMs: 300_000, rateMin: null, rateMax: null, splitMs: null }], audience: "club", squadIds: [] };
const individual: CoachWorkout = { ...land, id: uuid(), title: "Tom Ashworth’s session", audience: "rowers", workoutDate: "2026-11-26" };
const race: CalendarEvent = { id: uuid(), clubId: "c", kind: "race", name: "Head", firstDay: "2026-11-28", lastDay: "2026-11-29", place: "Putney", note: "", asksAvailability: true, squadIds: [] };
const data: ShareWeekData = {
  weekStartsOn: "monday", thisWeek: at(2026, 11, 23),
  practices: [practice(at(2026, 11, 25, 7), { title: "Water", squadIds: [] }), practice(at(2026, 12, 2, 7), { title: "Next week’s session" })],
  workouts: [land, individual], water: [water(at(2026, 11, 27, 7), { meetAt: "06:45" })], events: [race],
  squads: [{ id: novice, name: "Novice men" }],
};

function open() {
  const onClose = vi.fn();
  render(<ShareWeekDialog clubId="c" clubName="Test BC" now={NOW} onClose={onClose} />);
  return onClose;
}
const ready = async () => { await screen.findByText("Which week"); await waitFor(() => expect(svgToPng).toHaveBeenCalled()); };

beforeEach(() => {
  loadShareWeeks.mockResolvedValue(data);
  svgToPng.mockResolvedValue(png);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  for (const key of ["share", "canShare", "clipboard"]) Reflect.deleteProperty(navigator, key);
});

describe("ShareWeekCard", () => {
  it("footerText", () => {
    const { container } = render(<ShareWeekCard heading="This week" subheading="Test BC · 23–29 Nov" rows={[]} />);
    expect(container.textContent).toContain("Say if you can make it at rowingpals.com/go");
    expect(container.textContent).toContain("ROWING PALS");
    expect(container.textContent).toContain("Nothing planned yet");
  });

  it("isThreeSixtyWideAndAlwaysDark", () => {
    const { container } = render(<ShareWeekCard heading="This week" subheading="x" rows={[]} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("width")).toBe("360");
    expect(svg.querySelector("rect")!.getAttribute("fill")).toBe("#101114");
  });
});

describe("ShareWeekDialog", () => {
  it("drawsThisWeeksRowsAndNoNames", async () => {
    open();
    await ready();
    const svg = screen.getByRole("img", { name: "Picture to share" });
    const text = svg.textContent ?? "";
    expect(text).toContain("This week");
    expect(text).toContain("Test BC · 23–29 Nov");
    expect(text).toContain("Erg · 3 × 2,000 m");
    expect(text).toContain("meet 06:45");
    expect(text).toContain("Putney");
    expect(text).not.toContain("Next week’s session");
  });

  it("noNamesOnCard", async () => {
    open();
    await ready();
    const text = screen.getByRole("img", { name: "Picture to share" }).textContent ?? "";
    // A session set for chosen rowers is left off the picture, and no rower's name is ever read for it.
    expect(text).not.toContain("Tom");
    expect(text).not.toContain("Ashworth");
  });

  it("nextWeekAndASquadChangeThePicture", async () => {
    open();
    await ready();
    fireEvent.change(screen.getByLabelText("Which week"), { target: { value: "next" } });
    const text = () => screen.getByRole("img", { name: "Picture to share" }).textContent ?? "";
    expect(text()).toContain("Next week");
    expect(text()).toContain("30 Nov – 6 Dec");
    expect(text()).toContain("Next week’s session");
    fireEvent.change(screen.getByLabelText("Who for"), { target: { value: novice } });
    expect(text()).toContain("Novice men · 30 Nov – 6 Dec");
  });

  it("tabletShares", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share, canShare: vi.fn(() => true) });
    open();
    await ready();
    const button = await screen.findByRole("button", { name: "Share" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const arg = share.mock.calls[0][0] as { files: File[] };
    expect(arg.files).toHaveLength(1);
    expect(arg.files[0].name).toBe("rowing-pals-week-2026-11-23.png");
  });

  it("laptopDownloadsAndCopies", async () => {
    Object.assign(navigator, { clipboard: { write: vi.fn() } });
    vi.stubGlobal("ClipboardItem", vi.fn());
    open();
    await ready();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    const buttons = within(screen.getByRole("dialog")).getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(["Close", "Copy picture", "Download picture"]);
  });

  it.each([
    ["aMacThatCanShareStillCopiesFirst", false, ["Close", "Copy picture", "Share", "Download picture"]],
    ["anIPadSharesFirst", true, ["Close", "Share", "Copy picture", "Download picture"]],
  ])("%s", async (_name, coarse, expected) => {
    Object.assign(navigator, { share: vi.fn(), canShare: vi.fn(() => true), clipboard: { write: vi.fn() } });
    vi.stubGlobal("ClipboardItem", vi.fn());
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query.includes("coarse"), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    open();
    await ready();
    expect(within(screen.getByRole("dialog")).getAllByRole("button").map((b) => b.textContent)).toEqual(expected);
    expect(screen.queryByText("Paste it into your WhatsApp group.") === null).toBe(coarse);
  });

  it("aFailedLoadShowsTheErrorAndRetries", async () => {
    loadShareWeeks.mockRejectedValueOnce(new Error("offline"));
    open();
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t load it. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Which week");
  });

  it("closeAndEscapeLeave", async () => {
    const onClose = open();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
