import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GoTour, START_DELAY_MS } from "./GoTour";
import { hasSeen, markSeen, requestReplay } from "./tourStore";

const client = { auth: { getSession: async () => ({ data: { session: { user: { id: "rower-1" } } }, error: null }) } } as never;
const broken = { auth: { getSession: async () => { throw new Error("offline"); } } } as never;

function Week({ ready = true, club = true, startsByItself = true, c = client }: { ready?: boolean; club?: boolean; startsByItself?: boolean; c?: never }) {
  return (
    <main className="form-page">
      <div className="week-tabs">This week</div>
      {club && <section className="week-day go-todo">To do</section>}
      {club && <section aria-labelledby="go-club-heading"><h2 id="go-club-heading">Your club</h2></section>}
      <GoTour ready={ready} club={club} client={c} startsByItself={startsByItself} />
    </main>
  );
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    vi.advanceTimersByTime(START_DELAY_MS + 10);
  });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe("GoTour", () => {
  it("startsOnceTheWeekHasLoaded", async () => {
    const { rerender } = render(<Week ready={false} />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<Week />);
    await settle();
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 4 Your week");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("2 of 4 Say if you can come");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("3 of 4 To do");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("4 of 4 Your club");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(hasSeen("go", "rower-1")).toBe(true);
  });

  it("withoutTheClubsExtrasTwoCards", async () => {
    render(<Week club={false} />);
    await settle();
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 2 Your week");
  });

  it("notOnceSeenNorWithoutKnowingWhoYouAre", async () => {
    markSeen("go", "rower-1");
    const { unmount } = render(<Week />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    localStorage.clear();
    render(<Week c={broken} />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("showTheTourAgainFromAccount", async () => {
    markSeen("go", "rower-1");
    // Account asks, then goes back to the week, which mounts the tour.
    requestReplay("go");
    render(<Week startsByItself={false} />);
    await settle();
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 4 Your week");
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    // Only once per press.
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
