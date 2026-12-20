// The water flag, a session's safety bar, Club › Safety and Record a swim test….
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ClubSafetySection, useSafetySection } from "./ClubSafetySection";
import { RecordTestDialog } from "./RecordTestDialog";
import { DEFAULT_RULES, emptyDetails } from "./safetyRules";
import { SessionSafety } from "./SessionSafety";
import { WaterFlagBadge, WaterFlagControl } from "./WaterFlag";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("../shared/useUnsavedGuard", () => ({ useUnsavedGuard: () => {} }));
const svc = vi.hoisted(() => ({
  loadAccess: vi.fn(), loadWaterFlag: vi.fn(), setWaterFlag: vi.fn(), loadLaunchDrivers: vi.fn(), loadSafetyDetails: vi.fn(), loadNames: vi.fn(),
  setLaunchDriver: vi.fn(), reportIncident: vi.fn(), loadSafetyRules: vi.fn(), saveSafetyRules: vi.fn(), loadIncidents: vi.fn(),
  loadPracticeTitles: vi.fn(), recordSafetyTest: vi.fn(),
}));
vi.mock("./safetyService", async (actual) => ({ ...(await actual<object>()), ...svc }));

const NOW = new Date(2026, 11, 17, 9);
const manager = { canManage: true, isAdmin: false };

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  svc.loadAccess.mockResolvedValue(manager);
  svc.loadWaterFlag.mockResolvedValue({ flag: "amber", note: "crews of 8 and 4 only", setAt: new Date(2026, 11, 17, 7), setBy: "u" });
  svc.setWaterFlag.mockResolvedValue(undefined);
  svc.loadLaunchDrivers.mockResolvedValue(new Map([["p1", null]]));
  svc.loadSafetyDetails.mockResolvedValue(new Map([
    ["kim", { ...emptyDetails("kim"), launchDriver: true }], ["max", { ...emptyDetails("max"), launchDriver: true }], ["ann", emptyDetails("ann")],
  ]));
  svc.loadNames.mockResolvedValue(new Map([["kim", "Kim Lee"], ["max", "Max Nye"]]));
  svc.setLaunchDriver.mockResolvedValue(undefined);
  svc.reportIncident.mockResolvedValue("i1");
  svc.loadSafetyRules.mockResolvedValue(DEFAULT_RULES);
  svc.saveSafetyRules.mockResolvedValue(undefined);
  svc.loadIncidents.mockResolvedValue([]);
  svc.loadPracticeTitles.mockResolvedValue(new Map());
  svc.recordSafetyTest.mockResolvedValue(2);
});
afterEach(cleanup);

describe("the water flag", () => {
  test("theBadgeSaysTheFlagAndNoteAndNothingWithoutOne", async () => {
    render(<WaterFlagBadge clubId="c" />);
    expect(await screen.findByRole("status")).toHaveTextContent("Water: Amber · crews of 8 and 4 only");
    cleanup();
    svc.loadWaterFlag.mockResolvedValue(null);
    const { container } = render(<WaterFlagBadge clubId="c" />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  test("settingItSavesAndEveryBadgeReadsItAgain", async () => {
    render(<><WaterFlagBadge clubId="c" /><WaterFlagControl clubId="c" canManage /></>);
    const group = await screen.findByRole("radiogroup", { name: "Water flag" });
    expect(within(group).getByRole("radio", { name: "Amber" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(group).getByRole("radio", { name: "Red" }));
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "no crews out" } });
    svc.loadWaterFlag.mockResolvedValue({ flag: "red", note: "no crews out", setAt: NOW, setBy: "u" });
    fireEvent.click(screen.getByRole("button", { name: "Set the flag" }));
    // Generous waits: under the full suite's load the second read can take more than the default second.
    await waitFor(() => expect(svc.setWaterFlag).toHaveBeenCalledWith({}, "red", "no crews out"), { timeout: 3000 });
    await waitFor(() => expect(screen.getAllByRole("status")[0]).toHaveTextContent("Water: Red · no crews out"), { timeout: 3000 });
  });

  test("noneTakesItDownAndSomeoneWhoMayNotOnlySeesIt", async () => {
    render(<WaterFlagControl clubId="c" canManage />);
    fireEvent.click(await screen.findByRole("radio", { name: "None" }));
    expect(screen.queryByLabelText("Note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Set the flag" }));
    await waitFor(() => expect(svc.setWaterFlag).toHaveBeenCalledWith({}, null, "crews of 8 and 4 only"));
    cleanup();
    render(<WaterFlagControl clubId="c" canManage={false} />);
    expect(await screen.findByRole("status")).toHaveTextContent("Water: Amber");
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });
});

describe("a session's safety bar", () => {
  const open = (o: { isOuting?: boolean } = {}) =>
    render(<SessionSafety practiceId="p1" clubId="c" title="UT2 paddle" startsAt={new Date(2026, 11, 19, 7)} isOuting={o.isOuting ?? true} now={NOW} />);

  test("anOutingPicksALaunchDriverFromThoseWhoCanDrive", async () => {
    open();
    const pick = await screen.findByLabelText("Launch driver");
    expect([...(pick as HTMLSelectElement).options].map((o) => o.text)).toEqual(["No launch driver yet", "Kim Lee", "Max Nye"]);
    fireEvent.change(pick, { target: { value: "max" } });
    await waitFor(() => expect(svc.setLaunchDriver).toHaveBeenCalledWith({}, "p1", "max"));
    expect(screen.getByRole("status")).toHaveTextContent("Water: Amber");
  });

  test("aFailedPickGoesBackAndSaysWhy", async () => {
    svc.setLaunchDriver.mockRejectedValue(new Error("They aren't in your club."));
    open();
    const pick = await screen.findByLabelText("Launch driver");
    fireEvent.change(pick, { target: { value: "kim" } });
    expect(await screen.findByText(/They aren't in your club\./)).toBeInTheDocument();
  });

  test("anyOtherSessionHasJustReportAnIncident", async () => {
    open({ isOuting: false });
    expect(await screen.findByRole("button", { name: "Report an incident" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Launch driver")).toBeNull();
    expect(svc.loadLaunchDrivers).not.toHaveBeenCalled();
  });

  test("reportingAnIncidentSendsWhenAndWhat", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Report an incident" }));
    const dialog = screen.getByRole("dialog", { name: "Report an incident" });
    expect(within(dialog).getByText("UT2 paddle, Sat 19 Dec")).toBeInTheDocument();
    // It hasn't started: the time it opens at is now.
    expect(within(dialog).getByLabelText("When")).toHaveValue("2026-12-17T09:00");
    expect(within(dialog).getByRole("button", { name: "Report" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("What happened"), { target: { value: "Bow seat capsized at the bridge" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Report" }));
    await waitFor(() => expect(svc.reportIncident).toHaveBeenCalledWith({}, "p1", new Date(2026, 11, 17, 9), "Bow seat capsized at the bridge"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("itIsNotThereForSomeoneWhoMayNotOrBeforeTheMigration", async () => {
    svc.loadAccess.mockResolvedValue({ canManage: false, isAdmin: false });
    const { container } = open();
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    cleanup();
    svc.loadAccess.mockResolvedValue(null);
    const second = open();
    await act(async () => {});
    expect(second.container).toBeEmptyDOMElement();
  });
});

describe("Club › Safety", () => {
  const open = () => render(<MemoryRouter><ClubSafetySection clubId="c" now={NOW} /></MemoryRouter>);

  test("aRuleChangedSavesThatCategory", async () => {
    open();
    const box = await screen.findByRole("checkbox", { name: "Novices need: British Rowing number" });
    expect(box).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Seniors need: British Rowing number" })).toBeChecked();
    fireEvent.click(box);
    await waitFor(() => expect(svc.saveSafetyRules).toHaveBeenCalledWith({}, "novice", { ...DEFAULT_RULES.novice, needsBrToRace: true }));
    expect(box).toBeChecked();
  });

  test("aRefusedChangeGoesBack", async () => {
    svc.saveSafetyRules.mockRejectedValue(new Error("Only your club's coaches, admins and safety officer can change this."));
    open();
    const box = await screen.findByRole("checkbox", { name: "Novices need: Swim test" });
    fireEvent.click(box);
    expect(await screen.findByText(/can change this/)).toBeInTheDocument();
    expect(box).toBeChecked();
  });

  test("incidentReportsListWhenWhereAndWho", async () => {
    svc.loadIncidents.mockResolvedValue([
      { id: "i1", practiceId: "p1", happenedAt: new Date(2026, 11, 10, 7, 15), what: "Capsize at the bridge", reportedBy: "max", createdAt: NOW },
    ]);
    svc.loadNames.mockResolvedValue(new Map([["max", "Max Nye"]]));
    svc.loadPracticeTitles.mockResolvedValue(new Map([["p1", { title: "Water", startsAt: new Date(2026, 11, 10, 7) }]]));
    open();
    expect(await screen.findByText("Thu 10 Dec 07:15")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Water" })).toHaveAttribute("href", "/session/p1");
    expect(screen.getByText("by Max Nye")).toBeInTheDocument();
    expect(screen.getByText("Capsize at the bridge")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Report an incident" }));
    expect(screen.getByRole("dialog", { name: "Report an incident" })).toBeInTheDocument();
  });

  test("itRendersNothingBeforeTheMigration", async () => {
    svc.loadIncidents.mockResolvedValue(null);
    const { container } = open();
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  test("useSafetySectionSaysWhetherTheCardIsWanted", async () => {
    function Probe() {
      const shown = useSafetySection("c");
      return <p>{String(shown)}</p>;
    }
    svc.loadAccess.mockResolvedValue(null);
    render(<Probe />);
    expect(await screen.findByText("false")).toBeInTheDocument();
  });
});

describe("Record a swim test…", () => {
  const people = [{ id: "ann", name: "Ann Ash", group: "Novice women" }, { id: "ben", name: "Ben Burr", group: "Novice men" }, { id: "dan", name: "Dan Dale", group: "Novice men" }];

  test("ticksAGroupAtOnceAndSavesTheTestForThem", async () => {
    const onRecorded = vi.fn();
    const onClose = vi.fn();
    render(<RecordTestDialog people={people} today={NOW} onRecorded={onRecorded} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Record a swim test" });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Find a rower or squad"), { target: { value: "novice men" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Tick all shown" }));
    expect(within(dialog).getByText("2 rowers ticked")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Capsize drill" }));
    expect(screen.getByRole("dialog", { name: "Record a capsize drill" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.recordSafetyTest).toHaveBeenCalledWith({}, ["ben", "dan"], "capsize", "2026-12-17"));
    expect(onRecorded).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  test("aDayAfterTodayIsRefused", () => {
    render(<RecordTestDialog people={people} picked={["ann"]} today={NOW} onRecorded={() => {}} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Done on"), { target: { value: "2026-12-30" } });
    expect(screen.getByText("That day hasn’t happened yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});
