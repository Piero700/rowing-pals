import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddBoatDialog } from "./boats/AddBoatDialog";
import { CrewPicker } from "./boats/CrewPicker";
import { AddMenu } from "./calendar/AddMenu";
import { MonthCard } from "./calendar/MonthCard";
import type { MonthData } from "./calendar/calendarTypes";
import { AnnouncementsPage } from "./announcements/AnnouncementsPage";
import { totals } from "./needs/needsYouRules";
import { member, nextWeekFor, TODAY, weekData } from "./needs/testData";
import { at } from "./rules/testFixtures";
import { clickOrTap } from "./shared/display";
import { VersionProvider } from "./version/VersionContext";

vi.mock("../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
vi.mock("./shell/useWide", () => ({ useWide: () => true }));
const svc = vi.hoisted(() => ({ loadAnnouncements: vi.fn(), loadAnnouncement: vi.fn(), loadAuthorNames: vi.fn() }));
vi.mock("./announcements/announcementService", () => svc);

const TAP = /\btap(s|ped|ping)?\b/i;
const as = (version: "old" | "new") => sessionStorage.setItem("rp.coach.version.tab", version);
const show = (ui: ReactElement) => render(<MemoryRouter><VersionProvider>{ui}</VersionProvider></MemoryRouter>);
const MONTH: MonthData = {
  weekStartsOn: "monday", from: at(2026, 12, 1, 0, 0), to: at(2027, 1, 1, 0, 0), practices: [], practiceAudiences: {}, responses: {}, events: [],
  eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
};
const boatDialog = () => (
  <AddBoatDialog whenText="Sat 17 Oct" savedBoats={[]} boats={[]} names={new Map()} available={null} cant={new Set()} busy={false} onAdd={() => {}} onNew={() => {}} onCancel={() => {}} />
);

beforeEach(() => {
  sessionStorage.clear();
  svc.loadAnnouncements.mockResolvedValue([]);
  svc.loadAuthorNames.mockResolvedValue({});
});
afterEach(() => sessionStorage.clear());

describe("clickOrTap", () => {
  it("picksByVersion", () => {
    expect(clickOrTap(true, "Click", "Tap")).toBe("Click");
    expect(clickOrTap(false, "Click", "Tap")).toBe("Tap");
  });
});

describe("newVersionSaysClick", () => {
  beforeEach(() => as("new"));

  it("announcements page", async () => {
    const { container } = show(<AnnouncementsPage clubId="c-1" now={at(2026, 12, 14, 12, 0)} />);
    await waitFor(() => expect(screen.queryByText(/Loading/)).toBeNull());
    expect(container.textContent).not.toMatch(TAP);
  });
  it("crew picker with no seat chosen", () => {
    const { container } = show(<CrewPicker title={null} caption={null} candidates={[]} canEmpty={false} seatTitleOf={() => ""} note={null} onChoose={() => {}} onEmpty={() => {}} />);
    expect(container.textContent).not.toMatch(TAP);
  });
  it("add boat dialog", () => {
    const { container } = show(boatDialog());
    expect(container.textContent).not.toMatch(TAP);
  });
  it("add menu", () => {
    const { container } = show(<AddMenu day={at(2026, 12, 14, 0, 0)} />);
    fireEvent.click(screen.getByRole("button", { name: /Add/ }));
    expect(container.textContent).not.toMatch(TAP);
    expect(container.textContent).toMatch(/they open it to read the rest/);
  });
  it("month card", () => {
    const { container } = show(<MonthCard data={MONTH} month={at(2026, 12, 1, 0, 0)} selected={at(2026, 12, 14, 0, 0)} today={at(2026, 12, 14, 0, 0)} onSelect={() => {}} onMonth={() => {}} />);
    expect(container.textContent).not.toMatch(TAP);
  });
  it("needs totals", () => {
    const data = weekData({ members: [member("ben", "Ben Carter")], nextWeek: nextWeekFor(["ben"]).nextWeek });
    const sub = totals(data, [], TODAY, undefined, true).find((t) => t.filter === "notAnswered")?.sub;
    expect(sub).toBe("Click to see who hasn’t");
  });
});

describe("oldVersionKeepsTap", () => {
  beforeEach(() => as("old"));

  it("crew picker", () => {
    show(<CrewPicker title={null} caption={null} candidates={[]} canEmpty={false} seatTitleOf={() => ""} note={null} onChoose={() => {}} onEmpty={() => {}} />);
    expect(screen.getByText("Tap a seat to choose who sits there.")).toBeInTheDocument();
  });
  it("add boat dialog", () => {
    show(boatDialog());
    expect(screen.getByText(/add it in a tap next time/)).toBeInTheDocument();
  });
  it("add menu", () => {
    show(<AddMenu day={at(2026, 12, 14, 0, 0)} />);
    fireEvent.click(screen.getByRole("button", { name: /Add/ }));
    expect(screen.getByText(/they tap it to read the rest/)).toBeInTheDocument();
  });
  it("month card", () => {
    show(<MonthCard data={MONTH} month={at(2026, 12, 1, 0, 0)} selected={at(2026, 12, 14, 0, 0)} today={at(2026, 12, 14, 0, 0)} onSelect={() => {}} onMonth={() => {}} />);
    expect(screen.getByText(/Tap a day to open its week/)).toBeInTheDocument();
  });
  it("needs totals", () => {
    const data = weekData({ members: [member("ben", "Ben Carter")], nextWeek: nextWeekFor(["ben"]).nextWeek });
    expect(totals(data, [], TODAY).find((t) => t.filter === "notAnswered")?.sub).toBe("Tap to see who hasn’t");
  });
});
