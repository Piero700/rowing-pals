import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountScreen } from "../account/AccountScreen";
import { ProfilePage } from "../coach/profile/ProfilePage";
import { REPLAY_EVENT, replayAsked } from "./tourStore";

const client = {
  auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } }, error: null }) },
  rpc: vi.fn(async () => ({ data: null, error: null })),
  from: () => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.eq = () => c;
    c.maybeSingle = () => Promise.resolve({ data: null, error: null });
    c.single = () => Promise.resolve({ data: null, error: null });
    return c;
  },
};
vi.mock("../lib/supabase", () => ({ getSupabase: () => client }));
vi.mock("../coach/profile/profileService", () => ({
  loadMyProfile: async () => ({ id: "u1", displayName: "Sam Coach", username: "sam", avatarPath: null }),
  avatarUrl: async () => null,
  saveDisplayName: vi.fn(),
  setAvatar: vi.fn(),
  removeAvatar: vi.fn(),
}));

afterEach(() => sessionStorage.clear());

describe("Show the tour again", () => {
  it("onTheCoachSitesProfile", async () => {
    const heard = vi.fn();
    window.addEventListener(REPLAY_EVENT, heard);
    const router = createMemoryRouter([{ path: "/profile", element: <ProfilePage clubName="Tyne RC" /> }], { initialEntries: ["/profile"] });
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "Show the tour again" }));
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toBe("coach");
    expect(replayAsked("coach")).toBe(true);
    window.removeEventListener(REPLAY_EVENT, heard);
  });

  it("notWithoutAClub", async () => {
    const router = createMemoryRouter([{ path: "/profile", element: <ProfilePage clubName={null} /> }], { initialEntries: ["/profile"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Name");
    expect(screen.queryByRole("button", { name: "Show the tour again" })).toBeNull();
  });

  it("onGosAccountGoesBackToTheWeek", () => {
    const onBack = vi.fn();
    render(<AccountScreen username="joe" onBack={onBack} onLeftClub={vi.fn()} onSignedOut={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Show the tour again" }));
    expect(replayAsked("go")).toBe(true);
    expect(onBack).toHaveBeenCalled();
  });
});
