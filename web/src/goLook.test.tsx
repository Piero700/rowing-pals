import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccountScreen } from "./account/AccountScreen";
import { WeekScreen } from "./week/WeekScreen";

// Vitest blanks .css imports, so read the stylesheet as text through the runtime's own fs (as coach/denseCss.test.ts).
type Fs = { readFileSync(path: URL, enc: "utf8"): string };
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as Fs;
const sourceOf = (name: string) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const css = sourceOf("./go.css").replace(/\/\*[\s\S]*?\*\//g, "");

vi.mock("./lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("./account/accountService", () => ({ loadClubName: async () => "Test BC", leaveClub: vi.fn(), signOut: vi.fn() }));
vi.mock("./week/weekService", () => ({
  load: async () => ({ from: new Date(), to: new Date(), practices: [], events: [], myAnswers: {}, myEventAnswers: {} }),
  respond: vi.fn(),
  respondEvent: vi.fn(),
  checkIn: vi.fn(),
}));

describe("the rower page", () => {
  it("isOneLookWithNoVersionSwitch", async () => {
    expect(sourceOf("../index.html")).toMatch(/<html[^>]* class="go"/);
    render(<AccountScreen username="joe" onBack={() => {}} onLeftClub={() => {}} onSignedOut={() => {}} />);
    await act(async () => {});
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByRole("heading", { name: "Account" }).parentElement).toHaveClass("go-header");
  });

  it("yourWeekNamesTheWeekInItsHeaderAndKeepsItsLinks", async () => {
    render(<WeekScreen isCoach onAccount={() => {}} />);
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

describe("go.css", () => {
  it("everyRuleIsUnderThisPagesClass", () => {
    const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(20);
    for (const list of selectors) {
      for (const sel of list.split(/,(?![^(]*\))/)) expect(sel.trim()).toMatch(/^\.go(?![\w-])/);
    }
  });

  it("phoneTargetsAre44pxAndColoursAreShared", () => {
    const phone = css.slice(0, css.indexOf("@media"));
    for (const name of ["--g-row", "--g-btn", "--g-hit"]) expect(phone).toContain(`${name}: 44px;`);
    expect(phone).toContain("--g-input: 16px;");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|gradient/i);
  });
});
