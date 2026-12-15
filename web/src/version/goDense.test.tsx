import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountScreen } from "../account/AccountScreen";
import { readVersion } from "../coach/version/versionStore";
import { WeekScreen } from "../week/WeekScreen";
import { GO_NEW_CLASS, GoVersionProvider, goVersionStore } from "./GoVersion";

// Vitest blanks .css imports, so read the stylesheet as text through the runtime's own fs (as coach/denseCss.test.ts).
type Fs = { readFileSync(path: URL, enc: "utf8"): string };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;
const sourceOf = (name: string) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const css = sourceOf("../go-dense.css").replace(/\/\*[\s\S]*?\*\//g, "");

vi.mock("../lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("../account/accountService", () => ({ loadClubName: async () => "Test BC", leaveClub: vi.fn(), signOut: vi.fn() }));
vi.mock("../week/weekService", () => ({
  load: async () => ({ from: new Date(), to: new Date(), practices: [], events: [], myAnswers: {}, myEventAnswers: {} }),
  respond: vi.fn(),
  respondEvent: vi.fn(),
  checkIn: vi.fn(),
}));

const root = document.documentElement;
const at = (search: string) => window.history.pushState({}, "", `/${search}`);
const account = () =>
  render(
    <GoVersionProvider>
      <AccountScreen username="joe" onBack={() => {}} onLeftClub={() => {}} onSignedOut={() => {}} />
    </GoVersionProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  at("");
});
afterEach(() => at(""));

describe("the rower page's New version", () => {
  it("startsOnTheOldVersion", async () => {
    account();
    await act(async () => {});
    expect(root).not.toHaveClass(GO_NEW_CLASS);
    expect(screen.getByRole("switch", { name: "New version" })).toHaveAttribute("aria-checked", "false");
    expect(document.querySelector(".go-header")).toBeNull();
  });

  it("theAccountSwitchTurnsItOnAndTheBrowserRemembers", async () => {
    const first = account();
    fireEvent.click(screen.getByRole("switch", { name: "New version" }));
    expect(root).toHaveClass(GO_NEW_CLASS);
    expect(screen.getByRole("heading", { name: "Account" }).parentElement).toHaveClass("go-header");
    first.unmount();
    expect(root).not.toHaveClass(GO_NEW_CLASS);
    account(); // as after a reload
    await act(async () => {});
    expect(root).toHaveClass(GO_NEW_CLASS);
  });

  it("versionInTheAddressTurnsItOnForThisTabAfterARedirect", () => {
    at("?version=new");
    expect(goVersionStore.read(window.location.search)).toBe("new");
    at("sign-in"); // the redirect drops the ?version=
    expect(goVersionStore.read(window.location.search)).toBe("new");
    expect(localStorage.getItem("rp.go.version")).toBeNull();
  });

  it("theCoachAppsSwitchIsSeparate", () => {
    goVersionStore.store("new");
    expect(readVersion("")).toBe("old");
  });

  it("yourWeekNamesTheWeekInItsHeaderAndKeepsItsLinks", async () => {
    goVersionStore.store("new");
    render(
      <GoVersionProvider>
        <WeekScreen isCoach onAccount={() => {}} />
      </GoVersionProvider>,
    );
    await act(async () => {});
    const header = document.querySelector(".go-header") as HTMLElement;
    expect(header).toHaveTextContent("Your week/ This week");
    expect(header).toContainElement(screen.getByRole("link", { name: "Coach tools" }));
    expect(header).toContainElement(screen.getByRole("button", { name: "Account" }));
    fireEvent.click(screen.getByRole("tab", { name: "Next week" }));
    await act(async () => {});
    expect(header).toHaveTextContent("/ Next week");
  });
});

describe("go-dense.css", () => {
  it("everyRuleIsUnderTheNewVersion", () => {
    const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(20);
    for (const list of selectors) {
      for (const sel of list.split(/,(?![^(]*\))/)) expect(sel.trim()).toMatch(/^\.go-v2(?![\w-])/);
    }
  });

  it("phoneTargetsAre44pxAndColoursAreShared", () => {
    const phone = css.slice(0, css.indexOf("@media"));
    for (const name of ["--g-row", "--g-btn", "--g-hit"]) expect(phone).toContain(`${name}: 44px;`);
    expect(phone).toContain("--g-input: 16px;");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|gradient/i);
  });
});
