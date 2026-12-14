import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { ChallengesSection } from "./ChallengesSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadChallenges: vi.fn(), canSetChallenges: vi.fn(), loadStandings: vi.fn() }));
vi.mock("./challengeService", () => svc);
const club = vi.hoisted(() => ({ loadMyClubRole: vi.fn(), loadSquads: vi.fn() }));
vi.mock("./clubService", () => club);

const row = (id: string, title: string, kind: string, startsOn: string, endsOn: string) => ({ id, clubId: "c-1", kind, title, targetM: 100_000, squadIds: [], startsOn, endsOn });

beforeEach(() => {
  vi.clearAllMocks();
  svc.canSetChallenges.mockResolvedValue(true);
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
    expect(links[0]).toHaveTextContent("1 – 30 Nov · 100,000m each");
    expect(links[0]).toHaveTextContent("You · 40,000m of 100,000m");
    expect(links[1]).toHaveTextContent("Starts Sun 20 Dec");
    expect(links[2]).toHaveTextContent("Finished 31 Oct");
    expect(screen.getByRole("link", { name: "New challenge" })).toHaveAttribute("href", "/challenges/new");
  });

  it("newChallengeIsLeftOutWhenTheDatabaseSaysTheCoachCannotSetThem", async () => {
    svc.canSetChallenges.mockResolvedValue(false);
    svc.loadChallenges.mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("No challenges yet. Your coaches and club admins set them; they show here and on your Feed.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New challenge" })).toBeNull();
  });

  it("noChallengesYetSaysSo", async () => {
    svc.loadChallenges.mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText(/^No challenges yet\. Set one/)).toBeInTheDocument();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadChallenges.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("Couldn’t load the challenges. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/^No challenges yet\./)).toBeInTheDocument();
  });
});
