import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CoachTour, START_DELAY_MS } from "./CoachTour";
import { hasSeen, markSeen, requestReplay } from "./tourStore";

const access = vi.hoisted(() => ({ value: { ready: true, admin: false } }));
vi.mock("../coach/payments/usePaymentsAccess", () => ({ usePaymentsAccess: () => access.value }));

const client = { auth: { getSession: async () => ({ data: { session: { user: { id: "coach-1" } } }, error: null }) } } as never;

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function Shell({ startsByItself = true, at = "/" }: { startsByItself?: boolean; at?: string }) {
  return (
    <MemoryRouter initialEntries={[at]}>
      <div className="coach-shell coach-v2">
        <nav aria-label="Coach">
          {["/", "/rowers", "/boats", "/races", "/payments", "/club"].map((to) => (
            <Link key={to} className="coach-nav" to={to}>{to}</Link>
          ))}
        </nav>
        <main>
          <Routes>
            <Route path="*" element={<Where />} />
          </Routes>
        </main>
        <CoachTour clubId="club-1" client={client} startsByItself={startsByItself} />
      </div>
    </MemoryRouter>
  );
}

/** Lets the signed-in id come back, then waits out the moment before the tour starts. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    vi.advanceTimersByTime(START_DELAY_MS + 10);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  access.value = { ready: true, admin: false };
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe("CoachTour", () => {
  it("startsOnceOnThisWeekAndOpensEachPageBehindItsCard", async () => {
    render(<Shell />);
    await settle();
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 5 This week and Needs doing");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("2 of 5 Your rowers");
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/boats");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/races");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    // Not an admin: no Payments card.
    expect(screen.getByRole("dialog")).toHaveAccessibleName("5 of 5 Your club");
    expect(screen.getByTestId("where")).toHaveTextContent("/club");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
    expect(hasSeen("coach", "coach-1")).toBe(true);
  });

  it("adminsGetPayments", async () => {
    access.value = { ready: true, admin: true };
    render(<Shell />);
    await settle();
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 6 This week and Needs doing");
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("5 of 6 Payments");
    expect(screen.getByTestId("where")).toHaveTextContent("/payments");
  });

  it("skippingRemembersAndBringsYouBack", async () => {
    render(<Shell />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
    expect(hasSeen("coach", "coach-1")).toBe(true);
  });

  it("notAgainOnceSeenNorOnAnotherPage", async () => {
    markSeen("coach", "coach-1");
    const { unmount } = render(<Shell />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    localStorage.clear();
    render(<Shell at="/calendar/practice/new" />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("waitsForWhetherYouAreAnAdmin", async () => {
    access.value = { ready: false, admin: false };
    render(<Shell />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("showTheTourAgainStartsItFromAnyPage", async () => {
    markSeen("coach", "coach-1");
    render(<Shell startsByItself={false} at="/profile" />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => requestReplay("coach"));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 5 This week and Needs doing");
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    // Pressed again, it shows again.
    act(() => requestReplay("coach"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
