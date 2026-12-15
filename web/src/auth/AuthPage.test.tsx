import { render, screen } from "@testing-library/react";
import { createMemoryRouter, createRoutesFromElements, RouterProvider } from "react-router-dom";
import type { ReactElement } from "react";
import { vi } from "vitest";
import { CreateClubScreen } from "../coach/club/CreateClubScreen";
import { NotCoachScreen } from "../coach/gate/NotCoachScreen";
import { BirthDateScreen } from "../setup/BirthDateScreen";
import { JoinClubScreen } from "../setup/JoinClubScreen";
import { UsernameScreen } from "../setup/UsernameScreen";
import { WaitingScreen } from "../setup/WaitingScreen";
import { AuthRoutes } from "./AuthRoutes";

// Vitest blanks .css imports, so read the stylesheets as text through the runtime's own fs (as goLook.test.tsx).
type Fs = { readFileSync(path: URL, enc: "utf8"): string };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;
const sourceOf = (name: string) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const css = sourceOf("./auth.css").replace(/\/\*[\s\S]*?\*\//g, "");

function show(path: string, state?: unknown) {
  const router = createMemoryRouter(createRoutesFromElements(AuthRoutes()), { initialEntries: [{ pathname: path, state }] });
  render(<RouterProvider router={router} />);
}

const clubs = vi.hoisted(() => [
  { id: "c1", name: "Riverside BC", location: "Durham", joinPolicy: "approval", memberCount: 1 },
]);
vi.mock("../lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("../setup/setupService", async (original) => ({ ...(await original<object>()), searchClubs: async () => clubs }));

describe("the steps after a new account", () => {
  const nothing = () => {};
  it.each<[string, ReactElement]>([
    ["Choose a username", <UsernameScreen onDone={nothing} />],
    ["Your date of birth", <BirthDateScreen onDone={nothing} onDeleted={nothing} />],
    ["Find your club", <JoinClubScreen onDone={nothing} />],
    ["Waiting for approval", <WaitingScreen clubName="Riverside BC" onDone={nothing} />],
    ["Create a club", <CreateClubScreen onDone={nothing} onCancel={nothing} />],
    ["The coach pages are for your club’s coaches.", <NotCoachScreen canMakeMeCoach onDone={nothing} />],
  ])("%s is in the same frame as sign in", (heading, screenElement) => {
    render(screenElement);
    expect(screen.getByRole("heading", { name: heading }).closest("main")).toHaveClass("auth-page");
    expect(screen.getByText("Rowing Pals")).toBeInTheDocument();
  });

  it("a club found shows its name, then its facts", async () => {
    render(<JoinClubScreen onDone={nothing} />);
    expect(await screen.findByRole("button", { name: "Riverside BC Durham · 1 member · Approval needed" })).toBeEnabled();
  });

  it("waiting names the club, or says your club", () => {
    render(<WaitingScreen clubName={null} onDone={nothing} />);
    expect(screen.getByText("Your club needs an admin to approve your request. You’ll be in as soon as they do.")).toBeInTheDocument();
  });
});

describe("the signed-out screens", () => {
  it.each([
    ["/sign-in", "Sign in"],
    ["/create-account", "Create account"],
    ["/verify", "Check your email"],
    ["/reset", "Reset password"],
  ])("%s has the app's name and its heading in the shared frame", (path, heading) => {
    show(path, { email: "joe@example.com" });
    expect(screen.getByRole("heading", { name: heading }).closest("main")).toHaveClass("auth-page");
    expect(screen.getByText("Rowing Pals")).toBeInTheDocument();
  });

  it("sign in offers Google and a new account", () => {
    show("/sign-in");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
  });

  it("both apps load one look, in the shared colours", () => {
    for (const entry of ["../main.tsx", "../coach/main.tsx"]) expect(sourceOf(entry)).toContain("auth/auth.css");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|gradient/i);
    const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"));
    for (const list of selectors) for (const sel of list.split(",")) expect(sel.trim()).toMatch(/^main\.auth-page/);
  });
});
