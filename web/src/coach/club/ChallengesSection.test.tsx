import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { ChallengesSection } from "./ChallengesSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadChallenges: vi.fn() }));
vi.mock("./challengeService", () => svc);

const row = (id: string, title: string, kind: string, startsOn: string, endsOn: string) => ({ id, clubId: "c-1", kind, title, targetM: 100_000, squadIds: [], startsOn, endsOn });

beforeEach(() => vi.clearAllMocks());

describe("ChallengesSection", () => {
  it("listsEveryChallengeWithItsKindDaysAndState", async () => {
    svc.loadChallenges.mockResolvedValue([
      row("ch-1", "100km in November", "target", "2026-11-01", "2026-11-30"),
      row("ch-0", "October", "club_total", "2026-10-01", "2026-10-31"),
    ]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" now={at(2026, 11, 28, 9)} /></MemoryRouter>);
    const links = await screen.findAllByRole("link", { name: /November|October/ });
    expect(links[0]).toHaveAttribute("href", "/challenges/ch-1");
    expect(links[0]).toHaveTextContent("Personal target · 1 – 30 Nov · 3 days left");
    expect(links[1]).toHaveTextContent("Club total · 1 – 31 Oct · Finished 31 Oct");
    expect(screen.getByRole("link", { name: "New challenge" })).toHaveAttribute("href", "/challenges/new");
  });

  it("noChallengesYetSaysSo", async () => {
    svc.loadChallenges.mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("No challenges yet.")).toBeInTheDocument();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadChallenges.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    render(<MemoryRouter><ChallengesSection clubId="c-1" /></MemoryRouter>);
    expect(await screen.findByText("Couldn’t load the challenges. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No challenges yet.")).toBeInTheDocument();
  });
});
