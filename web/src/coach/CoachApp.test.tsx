import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { CoachApp } from "./CoachApp";

vi.mock("../lib/supabase", () => ({
  getSupabase: () => ({ auth: { getSession: () => Promise.resolve({ data: { session: null }, error: null }) } }),
}));

test("showsSignInWhenSignedOut", async () => {
  window.history.pushState({}, "", "/coach/");
  render(<CoachApp />);
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

test("the create-account route is reachable under /coach", () => {
  window.history.pushState({}, "", "/coach/create-account");
  render(<CoachApp />);
  expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
});
