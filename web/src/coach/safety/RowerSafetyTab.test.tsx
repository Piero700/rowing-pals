import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { RowerSafetyTab } from "./RowerSafetyTab";
import { DEFAULT_RULES, emptyDetails, type SafetyDetails } from "./safetyRules";
import type { ClubSafety } from "./useClubSafety";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("../shared/useUnsavedGuard", () => ({ useUnsavedGuard: () => {} }));
const svc = vi.hoisted(() => ({ loadSafetyDetails: vi.fn(), loadRowerFees: vi.fn(), setLaunchDriverAllowed: vi.fn(), recordSafetyTest: vi.fn() }));
vi.mock("./safetyService", async (actual) => ({ ...(await actual<object>()), ...svc }));

const TODAY = new Date(2026, 11, 20, 10);
const safety = (o: Partial<ClubSafety["access"]> = {}): ClubSafety => ({
  access: { canManage: true, isAdmin: false, ...o }, rules: DEFAULT_RULES, details: new Map(), owed: null,
});
const dan = (over: Partial<SafetyDetails> = {}) => new Map([["dan", { ...emptyDetails("dan"), ...over }]]);
const row = (label: string) => screen.getByText(label, { selector: ".sf-row-label" }).closest(".sf-row") as HTMLElement;
const onChanged = vi.fn();

function open(s = safety(), category: string | null = "novice") {
  render(<RowerSafetyTab rowerId="dan" rowerName="Dan Dale" category={category} group="Novice men" safety={s} today={TODAY} onChanged={onChanged} />);
}

beforeEach(() => {
  for (const f of [...Object.values(svc), onChanged]) f.mockReset();
  svc.loadRowerFees.mockResolvedValue([]);
  svc.setLaunchDriverAllowed.mockResolvedValue(undefined);
  svc.recordSafetyTest.mockResolvedValue(1);
});
afterEach(cleanup);

describe("a rower's Safety tab", () => {
  test("aNoviceWithNothingFilledInAsDrawn", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan());
    open();
    await screen.findByText("Before going on the water");
    expect(row("Swim test")).toHaveTextContent("Not done");
    expect(row("Capsize drill")).toHaveTextContent("Not done");
    expect(row("Emergency contact")).toHaveTextContent("Not added");
    expect(row("British Rowing number")).toHaveTextContent("Not needed yet");
    expect(screen.getByText("Dan hasn’t added one yet")).toBeInTheDocument();
    const remind = screen.getByRole("link", { name: "Remind Dan" });
    expect(decodeURIComponent(remind.getAttribute("href")!)).toContain("Hi Dan, can you add an emergency contact");
    expect(svc.loadSafetyDetails).toHaveBeenCalledWith({}, ["dan"], true);
    // Not an admin: no Owes, and their fees aren't read.
    expect(screen.queryByText("Owes")).toBeNull();
    expect(svc.loadRowerFees).not.toHaveBeenCalled();
  });

  test("medicalNotesShowOnlyWhenTheDatabaseGivesThemAndSayWhoSeesThem", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan({ medicalNotes: "Asthma: inhaler in kit bag", medicalUpdatedAt: new Date(2026, 9, 6, 9) }));
    open();
    expect(await screen.findByText("Asthma: inhaler in kit bag")).toBeInTheDocument();
    expect(screen.getByText("Written by Dan, Tue 6 Oct · Only coaches and the safety officer see this")).toBeInTheDocument();
    cleanup();
    svc.loadSafetyDetails.mockResolvedValue(dan());
    open(safety({ isAdmin: true }));
    await screen.findByText("Before going on the water");
    expect(screen.queryByText("Medical notes")).toBeNull();
  });

  test("aContactAndDoneTestsShowTheirDetails", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan({
      swimTestOn: "2026-09-14", capsizeDrillOn: "2026-10-01", emergencyName: "Jo Dale", emergencyPhone: "07700 900123", emergencyRelation: "Mother", brNumber: "AB123",
    }));
    open(safety(), "senior");
    await screen.findByText("Before going on the water");
    expect(row("Swim test")).toHaveTextContent("14 Sep 2026");
    expect(row("Emergency contact")).toHaveTextContent("Added");
    expect(row("British Rowing number")).toHaveTextContent("AB123");
    expect(screen.getByRole("link", { name: "07700 900123" })).toHaveAttribute("href", "tel:07700900123");
    expect(screen.getByText("Mother")).toBeInTheDocument();
  });

  test("anAdminSeesWhatTheyOwe", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan());
    svc.loadRowerFees.mockResolvedValue([
      { feeId: "f1", title: "Membership 2026/27", status: "owed", dueP: 12000, paidP: 0, dueOn: "2026-12-11" },
      { feeId: "f2", title: "Kit order · Autumn", status: "paid", dueP: 4800, paidP: 4800, dueOn: "2026-11-01" },
    ]);
    open(safety({ isAdmin: true }));
    expect(await screen.findByText("Owes")).toBeInTheDocument();
    expect(row("Membership 2026/27")).toHaveTextContent("£120 · was due 11 Dec");
    expect(row("Kit order · Autumn")).toHaveTextContent("✓ Paid £48");
  });

  test("recordingASwimTestSavesItForThem", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan());
    open();
    await screen.findByText("Before going on the water");
    fireEvent.click(screen.getByRole("button", { name: "Record Dan’s swim test" }));
    const dialog = screen.getByRole("dialog", { name: "Record a swim test · Dan Dale" });
    fireEvent.change(within(dialog).getByLabelText("Done on"), { target: { value: "2026-12-15" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.recordSafetyTest).toHaveBeenCalledWith({}, ["dan"], "swim", "2026-12-15"));
    expect(onChanged).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("onlyThoseWhoMayRecordSeeRecordAndTheLaunchSwitch", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan({ launchDriver: true }));
    open(safety({ canManage: false }));
    await screen.findByText("Before going on the water");
    expect(screen.queryByRole("button", { name: /Record/ })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(row("Launch")).toHaveTextContent("Yes");
  });

  test("theLaunchSwitchSaysWhetherTheyCanDriveIt", async () => {
    svc.loadSafetyDetails.mockResolvedValue(dan());
    open();
    const box = await screen.findByRole("checkbox", { name: "Dan can drive the launch" });
    fireEvent.click(box);
    await waitFor(() => expect(svc.setLaunchDriverAllowed).toHaveBeenCalledWith({}, "dan", true));
    await waitFor(() => expect(row("Launch")).toHaveTextContent("Yes"));
  });

  test("aFailedReadSaysSoAndTriesAgain", async () => {
    svc.loadSafetyDetails.mockRejectedValueOnce(new Error("down")).mockResolvedValue(dan());
    open();
    expect(await screen.findByText("Couldn’t load their safety details. down")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Before going on the water")).toBeInTheDocument();
  });
});
