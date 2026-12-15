import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { ChallengesSection } from "./ChallengesSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadChallenges: vi.fn(), canSetChallenges: vi.fn(), loadStandings: vi.fn() }));
vi.mock("./challengeService", () => svc);
const events = vi.hoisted(() => ({ loadErgEvents: vi.fn() }));
vi.mock("./ergEventService", () => events);
const club = vi.hoisted(() => ({ loadMyClubRole: vi.fn(), loadSquads: vi.fn() }));
vi.mock("./clubService", () => club);

const row = (id: string, title: string, kind: string, startsOn: string, endsOn: string) => ({ id, clubId: "c-1", kind, title, targetM: 100_000, squadIds: [], startsOn, endsOn });

beforeEach(() => {
  vi.clearAllMocks();
  svc.canSetChallenges.mockResolvedValue(true);
  events.loadErgEvents.mockResolvedValue([]);
  svc.loadStandings.mockResolvedValue([{ userId: "me", displayName: "Me", metres: 40_000, squadIds: [] }]);
  club.loadMyClubRole.mockResolvedValue({ id: "me", role: "admin" });
  club.loadSquads.mockResolvedValue([]);
});

describe("ChallengesSection", () => {
  it("groupsOnNowComingUpAndFinishedWithTheIPhonesWords", async () => {
    svc.loadChallenges.mockResolvedValue([
      row("ch-0", "October", "club_total", "2026-10-01", "2026-10-31"),
      row("ch-1", "100km in November", "target", "2026-11-01", "2026-11-30"),
      row("ch-2", "Christmas", "target", "2026-12-20", "2027-01-05"),
    ]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" now={at(2026, 11, 28, 9)} /></MemoryRouter>);
    const links = await screen.findAllByRole("link", { name: /November|October|Christmas/ });
    expect(screen.getByRole("heading", { name: "On now" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Coming up" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Finished" })).toBeInTheDocument();
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/challenges/ch-1", "/challenges/ch-2", "/challenges/ch-0"]);
    expect(links[0]).toHaveTextContent("Personal target");
    expect(links[0]).toHaveTextContent("3 days left");
    expect(links[0]).toHaveTextContent("1 – 30 Nov · 100,000 m each");
    expect(links[0]).toHaveTextContent("You · 40,000 m of 100,000 m");
    expect(links[1]).toHaveTextContent("Starts Sun 20 Dec");
    expect(links[2]).toHaveTextContent("Finished 31 Oct");
    expect(screen.getByRole("link", { name: "New challenge" })).toHaveAttribute("href", "/challenges/new");
  });

  it("ergEventsSitInTheGroupsWithChallengesAndOpenTheirOwnPage", async () => {
    svc.loadChallenges.mockResolvedValue([row("ch-1", "100km in November", "target", "2026-11-01", "2026-11-30")]);
    const event = (id: string, title: string, startsAt: Date, endsAt: Date) => ({ id, clubId: "c-1", title, distanceM: 2000, durationMs: null, startsAt, endsAt });
    events.loadErgEvents.mockResolvedValue([
      event("e-0", "Old 2k", at(2026, 11, 7, 9), at(2026, 11, 7, 12)),
      event("e-1", "Club 2k day", at(2026, 11, 28, 8), at(2026, 11, 28, 12)),
      event("e-2", "Christmas 2k", at(2026, 12, 20, 9), at(2026, 12, 20, 12)),
    ]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" now={at(2026, 11, 28, 9)} /></MemoryRouter>);
    const links = await screen.findAllByRole("link", { name: /November|2k/ });
    // On now: what ends soonest first (the 12:00 event before the end of 30 Nov); then Coming up; then Finished.
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/challenges/event/e-1", "/challenges/ch-1", "/challenges/event/e-2", "/challenges/event/e-0"]);
    expect(links[0]).toHaveTextContent("Club test day · 2k");
    expect(links[0]).toHaveTextContent("On until 12:00");
    expect(links[0]).toHaveTextContent("Sat 28 Nov, 08:00–12:00");
    expect(links[2]).toHaveTextContent("Starts Sun 20 Dec 09:00");
    expect(links[3]).toHaveTextContent("Finished Sat 7 Nov");
    expect(screen.getByRole("link", { name: "New club test day" })).toHaveAttribute("href", "/challenges/event/new");
  });

  it("anEventListThatCannotBeReadOffersTryAgainLikeTheIPhone", async () => {
    svc.loadChallenges.mockResolvedValue([]);
    events.loadErgEvents.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("Couldn’t load the challenges. offline")).toBeInTheDocument();
  });

  it("newChallengeIsLeftOutWhenTheDatabaseSaysTheCoachCannotSetThem", async () => {
    svc.canSetChallenges.mockResolvedValue(false);
    svc.loadChallenges.mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("No challenges yet. Your coaches and club admins set them; they show here and on your Feed.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New challenge" })).toBeNull();
    expect(screen.queryByRole("link", { name: "New club test day" })).toBeNull();
  });

  it("noChallengesYetSaysSo", async () => {
    svc.loadChallenges.mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("No challenges yet. Set one: a personal target, a club total or squad against squad, or a club test day, like a 2k for everyone.")).toBeInTheDocument();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadChallenges.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("Couldn’t load the challenges. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/^No challenges yet\./)).toBeInTheDocument();
  });
});
