import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PostPage } from "./PostPage";
import type { Post, PostComment } from "./postService";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const svc = vi.hoisted(() => ({
  loadPost: vi.fn(), postPhotoUrls: vi.fn(), loadTestBanner: vi.fn(), loadReactions: vi.fn(), loadComments: vi.fn(), loadTags: vi.fn(), isReadOnlyForCoach: vi.fn(),
}));
vi.mock("./postService", async (importActual) => ({ ...(await importActual<typeof import("./postService")>()), ...svc }));

const NOW = new Date(2026, 11, 13, 12);
const post = (o: Partial<Post> = {}): Post => ({
  userId: "ann", author: { id: "ann", displayName: "Ann Archer", category: "novice", gender: "female" },
  caption: "Felt strong today", workoutLabel: "UT2", totalDistanceM: 10_000, totalTimeMs: 2_400_000, avgSplitMs: 120_000,
  photoVerified: true, loggedLate: false, postedAt: new Date(2026, 11, 3, 18, 42),
  galleryPaths: ["ann/extra.jpg"],
  segments: [
    { id: "g1", label: "warmup", position: 0, distanceM: 2000, timeMs: 500_000, splitMs: 125_000, rate: 18.4, monitorPhotoPath: "ann/w.jpg", screenPhotoPaths: [], wasEdited: false, reps: [] },
    { id: "g2", label: "main", position: 1, distanceM: 8000, timeMs: 1_900_000, splitMs: 118_750, rate: null, monitorPhotoPath: "ann/m1.jpg", screenPhotoPaths: ["ann/m2.jpg"], wasEdited: true,
      reps: [
        { number: 1, timeMs: 118_000, distanceM: 1000, splitMs: 118_000, rate: 22 },
        { number: 2, timeMs: 117_000, distanceM: 1000, splitMs: 117_000, rate: null },
      ] },
  ],
  ...o,
});
const url = (bucket: string, path: string) => `https://signed.example/${bucket}/${path}`;
const urls = new Map([["monitors/ann/w.jpg", url("m", "w")], ["monitors/ann/m1.jpg", url("m", "m1")], ["monitors/ann/m2.jpg", url("m", "m2")], ["monitors/ann/extra.jpg", url("m", "extra")], ["selfies/ann/s1.jpg", url("s", "s1")]]);
const comment = (n: number): PostComment => ({ id: `c${n}`, authorId: "ben", authorName: "Ben Brook", body: `Comment ${n}`, createdAt: new Date(NOW.getTime() - n * 3_600_000) });

function open() {
  return render(
    <MemoryRouter>
      <PostPage rowerId="ann" sessionId="s1" clubId="c-1" now={NOW} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  svc.loadPost.mockReset().mockResolvedValue(post());
  svc.postPhotoUrls.mockReset().mockResolvedValue(urls);
  svc.loadTestBanner.mockReset().mockResolvedValue(null);
  svc.loadReactions.mockReset().mockResolvedValue([]);
  svc.loadComments.mockReset().mockResolvedValue([]);
  svc.loadTags.mockReset().mockResolvedValue([]);
  svc.isReadOnlyForCoach.mockReset().mockResolvedValue(true);
});

describe("PostPage", () => {
  test("aPostTheDatabaseHidesIsNotAvailable", async () => {
    svc.loadPost.mockResolvedValue(null);
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("This post isn’t available.");
    expect(screen.queryByText("SESSION TOTAL")).not.toBeInTheDocument();
  });

  test("aFailedReadShowsWhyAndTryAgainReloads", async () => {
    svc.loadPost.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load this post. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("SESSION TOTAL")).toBeInTheDocument();
  });

  test("titleDateAuthorAndBackToTheRower", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "UT2" })).toBeInTheDocument();
    expect(screen.getByText("3 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Ann Archer")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to rower" })).toHaveAttribute("href", "/rowers/ann");
  });

  test("everyScreenOfEveryPieceThenTheExtrasSwipeWithDotsAndAltText", async () => {
    open();
    await screen.findByText("SESSION TOTAL");
    const photos = Array.from(document.querySelectorAll(".pp-strip img"));
    // Warm up, main screen 1 and 2, then the extra photo; the selfie is no page.
    expect(photos.map((i) => i.getAttribute("src"))).toEqual([url("m", "w"), url("m", "m1"), url("m", "m2"), url("m", "extra")]);
    expect(photos.every((i) => (i.getAttribute("alt") ?? "") !== "")).toBe(true);
    expect(screen.getByRole("img", { name: "Photo 1 of 4" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("img", { name: "Photo 2 of 4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous photo" })).toBeEnabled();
  });

  test("clickingAPhotoOpensItLargerAndEscapeClosesIt", async () => {
    open();
    await screen.findByText("SESSION TOTAL");
    fireEvent.click(screen.getAllByRole("button", { name: /^Open photo/ })[0]);
    const viewer = screen.getByRole("dialog", { name: "Photo" });
    expect(within(viewer).getByRole("img", { name: /Monitor photo/ })).toHaveAttribute("src", url("m", "w"));
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(viewer).getByRole("img", { name: /Monitor photo/ })).toHaveAttribute("src", url("m", "m1"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("totalsHaveTheEditedTagTheSplitAndWhenItWentUp", async () => {
    open();
    const total = (await screen.findByText("SESSION TOTAL")).closest(".pp-total") as HTMLElement;
    expect(total).toHaveTextContent("EDITED");
    expect(total).toHaveTextContent("10,000m");
    expect(total).toHaveTextContent("40:00.0 · 2:00.0 /500m");
    expect(total).toHaveTextContent("Posted Thu 3 Dec 2026 at 18:42");
  });

  test("aPostWithNoPhotosVerifiedAndLoggedLateSaysLoggedLater", async () => {
    svc.loadPost.mockResolvedValue(post({ photoVerified: false, loggedLate: true }));
    open();
    const total = (await screen.findByText("SESSION TOTAL")).closest(".pp-total") as HTMLElement;
    expect(total).toHaveTextContent("Logged later");
    expect(total).not.toHaveTextContent("EDITED");
  });

  test("splitBreakdownListsEachPieceWithItsRepsAndCollapses", async () => {
    open();
    const card = (await screen.findByText("SPLIT BREAKDOWN")).closest(".pp-breakdown") as HTMLElement;
    expect(card).toHaveTextContent("2");
    const rows = card.querySelectorAll(".pp-segment");
    expect(rows[0]).toHaveTextContent("WARMUP");
    expect(rows[0]).toHaveTextContent("2,000m");
    expect(rows[0]).toHaveTextContent("r18");
    // The main piece carries the workout's name, "—" for a missing rate.
    expect(rows[1]).toHaveTextContent("UT2");
    expect(rows[1]).toHaveTextContent("—");
    const reps = within(card).getAllByRole("row", { name: /^Rep/ });
    expect(reps.map((r) => r.getAttribute("aria-label"))).toEqual(["Rep 1", "Rep 2, fastest"]);
    expect(reps[1]).toHaveTextContent("1:57.0");
    expect(reps[1]).toHaveTextContent("–");
    fireEvent.click(screen.getByRole("button", { name: /SPLIT BREAKDOWN/ }));
    expect(card.querySelector(".pp-segment")).toBeNull();
  });

  test("aTestPostShowsItsResultPersonalBestAndRank", async () => {
    svc.loadTestBanner.mockResolvedValue({
      label: "2k", value: { duration: false, distanceM: 2000, timeMs: 425_200 }, isPersonalBest: true,
      overallRank: 3, categoryLabel: "novice women", categoryRank: 1,
    });
    open();
    const banner = (await screen.findByText("2k test")).closest(".pp-banner") as HTMLElement;
    expect(banner).toHaveTextContent("7:05.2");
    expect(banner).toHaveTextContent("Personal best");
    expect(banner).toHaveTextContent("3rd overall, 1st novice women");
  });

  test("aTestResultThatCantBeReadSaysSo", async () => {
    svc.loadTestBanner.mockRejectedValue(new Error("offline"));
    open();
    expect(await screen.findByText("Couldn’t load the test result.")).toBeInTheDocument();
  });

  test("reactionsShowOnlyWhenThereAreSomeAndNoOneCanReactHere", async () => {
    svc.loadReactions.mockResolvedValue([{ kind: { key: "fire", emoji: "🔥", name: "Fire" }, count: 4 }]);
    open();
    expect(await screen.findByRole("listitem", { name: "Fire, 4" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /react|add/i })).not.toBeInTheDocument();
  });

  test("noReactionsShowsNoRow", async () => {
    open();
    await screen.findByText("SESSION TOTAL");
    expect(screen.queryByRole("list", { name: "Reactions" })).not.toBeInTheDocument();
  });

  test("captionAndWhoTheyTrainedWith", async () => {
    svc.loadTags.mockResolvedValue([{ userId: "b", displayName: "Ben Brook" }, { userId: "c", displayName: "Cat Clarke" }]);
    open();
    expect(await screen.findByText("Felt strong today")).toBeInTheDocument();
    expect(screen.getByText("with Ben and Cat")).toBeInTheDocument();
  });

  test("commentsShowTheLastThreeThenViewAllAndThereIsNoComposer", async () => {
    svc.loadComments.mockResolvedValue([comment(5), comment(4), comment(3), comment(2), comment(1)]);
    open();
    expect(await screen.findByText("COMMENTS")).toBeInTheDocument();
    expect(screen.getAllByText(/^Comment \d$/).map((c) => c.textContent)).toEqual(["Comment 3", "Comment 2", "Comment 1"]);
    expect(screen.getByText("3h")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View all 5" }));
    expect(screen.getAllByText(/^Comment \d$/)).toHaveLength(5);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  test("noCommentsSaysSo", async () => {
    open();
    expect(await screen.findByText("No comments yet.")).toBeInTheDocument();
  });

  test("aCoachIsToldTheyCanOnlyLook", async () => {
    open();
    expect(await screen.findByText("You can see this as their coach. Only people they share it with can comment or react.")).toBeInTheDocument();
  });

  test("theSelfieIsAnInsetThatSwapsWithTheFirstPhoto", async () => {
    open();
    await screen.findByText("SESSION TOTAL");
    const first = () => document.querySelector(".pp-strip img") as HTMLElement;
    const inset = () => document.querySelector(".pp-inset img") as HTMLElement;
    expect(first()).toHaveAttribute("src", url("m", "w"));
    expect(inset()).toHaveAttribute("src", url("s", "s1"));
    expect(inset()).toHaveAttribute("alt", "Selfie from the post");
    fireEvent.click(screen.getByRole("button", { name: /Show the selfie/ }));
    expect(first()).toHaveAttribute("src", url("s", "s1"));
    expect(inset()).toHaveAttribute("src", url("m", "w"));
  });

  test("withoutASelfieThereIsNoInset", async () => {
    svc.postPhotoUrls.mockResolvedValue(new Map([...urls].filter(([k]) => !k.startsWith("selfies/"))));
    open();
    await screen.findByText("SESSION TOTAL");
    expect(document.querySelector(".pp-inset")).toBeNull();
  });
});
