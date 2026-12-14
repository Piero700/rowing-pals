import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeRower } from "./makeRower";
import { RowerPage } from "./RowerPage";
import { ASOF, ann, ben, prediction, predictions, rosterData } from "./rowersFixtures";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const athleteDetails = vi.fn();
const rowerPosts = vi.fn();
const rowerTests = vi.fn();
const clubTests = vi.fn();
const termMarks = vi.fn();
const coachEnteredBests = vi.fn();
const coachDeleteDeclaredBest = vi.fn();
vi.mock("./rowersService", () => ({
  athleteDetails: (...a: unknown[]) => athleteDetails(...a),
  rowerPosts: (...a: unknown[]) => rowerPosts(...a),
  rowerTests: (...a: unknown[]) => rowerTests(...a),
  clubTests: (...a: unknown[]) => clubTests(...a),
  termMarks: (...a: unknown[]) => termMarks(...a),
  coachEnteredBests: (...a: unknown[]) => coachEnteredBests(...a),
  coachDeleteDeclaredBest: (...a: unknown[]) => coachDeleteDeclaredBest(...a),
}));

const test2k = { user_id: ann, distance_key: "2k", distance_m: 2000, time_ms: 425_200, split_ms: 106_300, set_at: "2026-09-14T09:00:00Z" };
const test30 = { user_id: ann, distance_key: "30min", distance_m: 7500, time_ms: 1_800_000, split_ms: 120_000, set_at: "2026-08-02T09:00:00Z" };

function open(id = ann, p = prediction(), data = rosterData()) {
  const card = makeRower(data, predictions({ [ann]: p, [ben]: null }), id, ASOF, "monday");
  return render(
    <MemoryRouter>
      <RowerPage rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  athleteDetails.mockReset().mockResolvedValue({ [ann]: { birthDate: new Date(2004, 5, 1), weightKg: 74 } });
  rowerPosts.mockReset().mockResolvedValue([{ sessionId: "p1", photoUrl: "https://signed.example/p1.jpg" }, { sessionId: "p2", photoUrl: null }]);
  rowerTests.mockReset().mockResolvedValue([test2k, test30]);
  clubTests.mockReset().mockResolvedValue([]);
  coachEnteredBests.mockReset().mockResolvedValue([]);
  coachDeleteDeclaredBest.mockReset().mockResolvedValue(undefined);
  termMarks.mockReset().mockResolvedValue({ marks: ["present", "late", "absent", "excused", "present"], span: "this term" });
});

const headings = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

describe("RowerPage", () => {
  test("rowerPageSections", async () => {
    open();
    expect(await screen.findByText("Posts")).toBeInTheDocument();
    // The iPhone's sections, in its order (left column, then right).
    expect(headings()).toEqual([
      "Weekly volume · 8 weeks", "Zone mix · last 4 weeks", "Effort trend", "Tests", "Attendance · this term", "Posts",
    ]);
    // Identity: name, squads, age 22 on 7 Oct 2026, the weight the database gave, private account.
    expect(screen.getByRole("heading", { name: "Ann Archer" })).toBeInTheDocument();
    expect(screen.getByText("Novices")).toBeInTheDocument();
    expect(screen.getByText("Age 22")).toBeInTheDocument();
    expect(screen.getByText("74.0 kg")).toBeInTheDocument();
    expect(screen.getByText("Private account")).toBeInTheDocument();
    // This week: km against the target, sessions, predicted time with its range.
    const week = screen.getByText("of 70 km").closest(".rp-week") as HTMLElement;
    expect(week).toHaveTextContent("22.0of 70 km");
    expect(week).toHaveTextContent("3sessions");
    expect(week).toHaveTextContent("7:01pred. ±4s");
    // Tests with power and W/kg: 106.3 s/500m is 291 W; 291.4 / 74 = 3.94.
    const tests = screen.getByText("2k", { selector: ".rp-test-label" }).closest("li") as HTMLElement;
    expect(tests).toHaveTextContent("14 Sep · 291 W · 3.94 W/kg");
    expect(tests).toHaveTextContent("PB");
    expect(tests).toHaveTextContent("7:05.2");
    expect(screen.getByText("30min", { selector: ".rp-test-label" }).closest("li")).toHaveTextContent("7,500m");
    // This term's marks, with how many were attended of how many counted (Excused left out).
    expect(screen.getByText("3 of 4")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /^(Present|Late|Absent|Excused)$/ }).map((m) => m.textContent)).toEqual(["P", "L", "A", "E", "P"]);
  });

  test("volumeAndZoneAndEffortComeFromTheRosterRead", async () => {
    open();
    // Eight weekly bars, this week (22 km) last, and 28 September's week before it (36 km).
    const bars = screen.getAllByRole("img", { name: /^Week of/ });
    expect(bars).toHaveLength(8);
    expect(bars[7]).toHaveAttribute("aria-label", "Week of 5 October: 22,000 metres");
    expect(bars[6]).toHaveAttribute("aria-label", "Week of 28 September: 30,000 metres");
    // Zone mix over four weeks: 10 km UT2 and 6 km AT.
    const legend = document.querySelector(".rc-zone-legend") as HTMLElement;
    expect(legend).toHaveTextContent("UT263%");
    expect(legend).toHaveTextContent("AT38%");
    // Effort: this week's one rating of 8, shown with its week.
    expect(screen.getByText("8.0 / 10", { selector: ".rp-effort-now" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Effort trend, 8 weeks" })).toBeInTheDocument();
  });

  test("compareLink", async () => {
    open();
    expect(await screen.findByRole("link", { name: "Compare this rower" })).toHaveAttribute("href", "/compare?with=ann");
  });

  test("juniorBodyweightHiddenShowsNoChip", async () => {
    athleteDetails.mockResolvedValue({ [ann]: { birthDate: new Date(2010, 0, 1), weightKg: null } });
    open();
    expect(await screen.findByText("Age 16")).toBeInTheDocument();
    expect(screen.queryByText(/kg$/)).not.toBeInTheDocument();
    // And no W/kg without a weight.
    expect(document.body.textContent).not.toMatch(/W\/kg/);
    expect(document.body.textContent).toMatch(/291 W/);
  });

  test("noDetailsFromTheDatabaseShowsNoAgeOrWeight", async () => {
    athleteDetails.mockResolvedValue({});
    open();
    await screen.findByText("Posts");
    expect(screen.queryByText(/^Age /)).not.toBeInTheDocument();
    expect(screen.queryByText(/kg$/)).not.toBeInTheDocument();
  });

  test("photosAreSignedLinksWithAltText", async () => {
    open();
    const photo = await screen.findByAltText("Monitor photo from a post");
    expect(photo).toHaveAttribute("src", "https://signed.example/p1.jpg");
    expect(screen.getByRole("img", { name: "Post without a photo" })).toBeInTheDocument();
    expect(rowerPosts).toHaveBeenCalledWith(expect.anything(), ann);
  });

  test("flagsShowAsCardsWithTheLongerLine", async () => {
    // Ben: nothing since 20 September.
    open(ben);
    const flag = await screen.findByRole("group", { name: "No recent session" });
    expect(flag).toHaveTextContent("Their last session was 17 days ago.");
    expect(flag).toHaveClass("rp-flag-warning");
    // No tests, posts or marks yet read as the iPhone's empty lines.
    expect(screen.getByRole("heading", { name: "Ben Brook" })).toBeInTheDocument();
  });

  test("emptyStatesUseTheiPhonesWords", async () => {
    rowerTests.mockResolvedValue([]);
    rowerPosts.mockResolvedValue([]);
    termMarks.mockResolvedValue({ marks: [], span: "last 8 weeks" });
    open(ben, prediction(), rosterData({ totals: [], sessions: [], twoKs: [] }));
    expect(await screen.findByText("No test results yet.")).toBeInTheDocument();
    expect(screen.getByText("No posts yet.")).toBeInTheDocument();
    expect(screen.getByText("No sessions in the last 8 weeks.")).toBeInTheDocument();
    expect(screen.getByText("No zoned erg sessions in the last 4 weeks.")).toBeInTheDocument();
    expect(screen.getByText("No effort ratings in the last 8 weeks.")).toBeInTheDocument();
    expect(screen.getByText("No ratings this week")).toBeInTheDocument();
    // No marks taken: no Attendance section at all.
    expect(screen.queryByText(/^Attendance/)).not.toBeInTheDocument();
  });

  test("aFailedReadShowsTheMessageAndTryAgainReloads", async () => {
    rowerPosts.mockRejectedValueOnce(new Error("permission denied"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load this rower. permission denied");
    // What the roster read gave still shows.
    expect(screen.getByText("Weekly volume · 8 weeks")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("Posts")).toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("clickingTheEffortChartReadsAWeek", async () => {
    open();
    const dots = await screen.findAllByRole("button", { name: /out of 10/ });
    // Two rated weeks (this week's 8, the week of 28 September's 5): the latest is chosen to start.
    expect(dots).toHaveLength(2);
    const panel = document.querySelector(".rc-effort-panel") as HTMLElement;
    expect(panel).toHaveTextContent("This week");
    expect(panel).toHaveTextContent("8.0 / 10");
    fireEvent.click(dots[0]);
    expect(panel).toHaveTextContent("Week of 28 Sep");
    expect(panel).toHaveTextContent("5.0 / 10");
    expect(within(panel).getByText("Average effort per session")).toBeInTheDocument();
  });

  test("aFailedDetailsReadStillShowsThePageWithoutAgeOrWeight", async () => {
    athleteDetails.mockRejectedValue(new Error("no details"));
    open();
    expect(await screen.findByText("Posts")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Age /)).not.toBeInTheDocument();
    expect(screen.queryByText(/ kg$/)).not.toBeInTheDocument();
    expect(screen.getByText("2k", { selector: ".rp-test-label" })).toBeInTheDocument();
  });

  test("aTestRowOpensItsPBHistoryAndAPostTileOpensThePost", async () => {
    open();
    const row = (await screen.findByText("2k", { selector: ".rp-test-label" })).closest("a") as HTMLElement;
    expect(row).toHaveAttribute("href", `/rowers/${ann}/pb/2k`);
    expect(screen.getByText("30min", { selector: ".rp-test-label" }).closest("a")).toHaveAttribute("href", `/rowers/${ann}/pb/30min`);
    const tiles = screen.getAllByRole("link", { name: "Open post" });
    expect(tiles.map((t) => t.getAttribute("href"))).toEqual([`/rowers/${ann}/post/p1`, `/rowers/${ann}/post/p2`]);
  });

  test("enteredScoresListWithDeleteThatAsksFirst", async () => {
    coachEnteredBests.mockResolvedValue([{ id: "b1", distanceM: 2000, timeMs: 425_200, setOn: "2026-09-14", enteredBy: "coach" }]);
    const onScoresChanged = vi.fn().mockResolvedValue(undefined);
    const card = makeRower(rosterData(), predictions({ [ann]: prediction(), [ben]: null }), ann, ASOF, "monday");
    render(
      <MemoryRouter>
        <RowerPage rower={card} data={rosterData()} startsOn="monday" asOf={ASOF} clubId="c-1" onScoresChanged={onScoresChanged} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Scores entered by coaches")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a test score" })).toHaveAttribute("href", "/rowers/ann/test/new");
    const confirm = vi.spyOn(window, "confirm");
    fireEvent.click(screen.getByRole("button", { name: "Delete 2k score from 14 Sep" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(coachDeleteDeclaredBest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete 2k score from 14 Sep" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: /Delete .*’s 2k/ })).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(coachDeleteDeclaredBest).toHaveBeenCalledWith(expect.anything(), "b1"));
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
    await waitFor(() => expect(onScoresChanged).toHaveBeenCalled());
  });

  test("anOldScoreShowsItsYear", async () => {
    coachEnteredBests.mockResolvedValue([{ id: "b1", distanceM: 2000, timeMs: 425_200, setOn: "2025-09-14", enteredBy: "coach" }]);
    open();
    expect(await screen.findByRole("button", { name: "Delete 2k score from 14 Sep 2025" })).toBeInTheDocument();
  });

  test("aFailedReadOfEnteredScoresShowsTheErrorWithTryAgain", async () => {
    coachEnteredBests.mockRejectedValue(new Error("permission denied"));
    open();
    expect(await screen.findByText(/Couldn’t load this rower\. permission denied/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  test("deleteErrorShownUnderTheList", async () => {
    coachEnteredBests.mockResolvedValue([{ id: "b1", distanceM: 2000, timeMs: 425_200, setOn: "2026-09-14", enteredBy: "coach" }]);
    coachDeleteDeclaredBest.mockRejectedValue(new Error("That score no longer exists."));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete 2k score from 14 Sep" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("That score no longer exists.")).toBeInTheDocument();
  });
});
