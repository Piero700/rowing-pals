import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { CoachApp } from "./CoachApp";

let session: unknown = null;
let sessionError: unknown = null;
let profile: Record<string, unknown> = {};
vi.mock("../lib/supabase", () => ({
  getSupabase: () => ({
    auth: { getSession: () => Promise.resolve({ data: { session }, error: sessionError }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => {
          const rows = table === "athlete_private" ? [{ birth_date: "2000-01-01" }] : table === "club_join_requests" ? [] : [profile];
          return Object.assign(Promise.resolve({ data: rows, error: null }), {
            maybeSingle: () => Promise.resolve({ data: profile, error: null }),
          });
        },
      }),
      upsert: () => Promise.resolve({ error: null }),
    }),
  }),
}));

function open() {
  window.history.pushState({}, "", "/coach/");
  render(<CoachApp />);
}

beforeEach(() => {
  session = { user: { id: "u1", email: "a@b.c", user_metadata: {} } };
  sessionError = null;
  profile = { username: "jo", club_id: "c1", is_coach: false, club_role: "member" };
});

test("aSessionErrorIsShownNotSwallowed", async () => {
  sessionError = new Error("boom");
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load your account");
});

test("aMemberWhoIsNotACoachIsAskedToAskTheOwner", async () => {
  open();
  expect(await screen.findByText("Ask your club’s owner to make you a coach.")).toBeInTheDocument();
});

test("anOwnerWhoIsNotACoachMayMakeThemselvesOne", async () => {
  profile = { ...profile, club_role: "owner" };
  open();
  expect(await screen.findByRole("button", { name: "Make me a coach" })).toBeInTheDocument();
});

test("aCoachGetsPastTheGate", async () => {
  profile = { ...profile, is_coach: true };
  open();
  expect(await screen.findByRole("navigation", { name: "Coach" })).toBeInTheDocument();
  expect(screen.queryByText(/coach pages are for/)).not.toBeInTheDocument();
});

test("noClubOffersCreateAClubAndGoBack", async () => {
  profile = { username: "jo", club_id: null, is_coach: false, club_role: null };
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Create a club" }));
  expect(await screen.findByRole("heading", { name: "Create a club" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(await screen.findByRole("heading", { name: "Find your club" })).toBeInTheDocument();
});
