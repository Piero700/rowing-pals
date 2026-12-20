import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { AnnouncementEditor } from "./AnnouncementEditor";
import { loadMembers, loadSquads } from "../calendar/calendarService";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});
const svc = vi.hoisted(() => ({ loadAnnouncement: vi.fn(), loadAuthorNames: vi.fn(), postAnnouncement: vi.fn(), updateAnnouncement: vi.fn(), deleteAnnouncement: vi.fn() }));
vi.mock("./announcementService", () => svc);
vi.mock("../calendar/calendarService", () => ({ loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("../club/clubService", () => ({ loadMyClubRole: vi.fn(async () => ({ id: "m0", role: "coach" })) }));

const NOW = at(2026, 12, 14, 12, 0);
const stored = {
  id: "a-1", clubId: "c-1", heading: "Kit order closes Friday", message: "Sizes to Sam.", expiresAt: at(2026, 12, 18, 18, 20),
  createdBy: "u-1", createdAt: at(2026, 12, 11, 18, 20), audience: "club", squads: [],
};

function open(announcementId: string | null, onDone = vi.fn()) {
  const router = createMemoryRouter([{ path: "/", element: <AnnouncementEditor clubId="c-1" announcementId={announcementId} onDone={onDone} now={NOW} /> }]);
  render(<RouterProvider router={router} />);
  return onDone;
}
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const post = () => fireEvent.click(screen.getByRole("button", { name: /^(Post|Save)$/ }));

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  guard.mockReset();
  vi.mocked(loadMembers).mockReset().mockResolvedValue([]);
  vi.mocked(loadSquads).mockReset().mockResolvedValue([{ id: "q1", name: "Novices", memberIds: ["m0", "m1", "m2"] }, { id: "q2", name: "Seniors", memberIds: ["m2", "m3"] }]);
  svc.loadAnnouncement.mockResolvedValue(stored);
  svc.loadAuthorNames.mockResolvedValue({ "u-1": "Sarah Lin" });
  svc.postAnnouncement.mockResolvedValue("a-new");
  svc.updateAnnouncement.mockResolvedValue(undefined);
  svc.deleteAnnouncement.mockResolvedValue(undefined);
});

describe("a new announcement", () => {
  it("opensForTwentyFourHoursWithTheAlertOn", () => {
    open(null);
    expect(screen.getByRole("heading", { level: 1, name: "New announcement" })).toBeInTheDocument();
    expect(field("On the Feed for").value).toBe("day");
    expect(Array.from((field("On the Feed for") as unknown as HTMLSelectElement).options).map((o) => o.text)).toEqual(["24 hours", "3 days", "1 week", "Until…"]);
    expect(screen.getByRole("checkbox", { name: "Send an alert" })).toBeChecked();
    expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
    expect(screen.getByText("Comes off the Feed Tue 15 Dec, 12:00. It stays in the Calendar.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
  });

  it("headingLimit", () => {
    open(null);
    fireEvent.change(field("Heading"), { target: { value: "x".repeat(81) } });
    expect(screen.getByRole("alert")).toHaveTextContent("Keep the heading to 80 characters.");
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    fireEvent.change(field("Heading"), { target: { value: "x".repeat(80) } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
  });

  it("postsWithTheAlertAndGoesBack", async () => {
    const done = open(null);
    fireEvent.change(field("Heading"), { target: { value: " Kit order " } });
    fireEvent.change(screen.getByLabelText("The details"), { target: { value: "By Friday" } });
    expect(screen.getByText(/Rowers also get “New announcement: Kit order ”/)).toBeInTheDocument();
    post();
    await waitFor(() => expect(done).toHaveBeenCalled());
    const [, draft, alert] = svc.postAnnouncement.mock.calls[0];
    expect(draft.heading).toBe(" Kit order ");
    expect(draft.message).toBe("By Friday");
    expect(alert).toBe(true);
    // 24 hours from the moment of saving.
    expect(Math.abs(draft.expiresAt.getTime() - Date.now() - 24 * 3600_000)).toBeLessThan(60_000);
  });

  it("untickingTheAlertPostsWithoutOne", async () => {
    const done = open(null);
    fireEvent.change(field("Heading"), { target: { value: "Kit" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Send an alert" }));
    post();
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(svc.postAnnouncement.mock.calls[0][2]).toBe(false);
  });

  it("untilIsALocalDateAndTimeSentAsThatMoment", async () => {
    const done = open(null);
    fireEvent.change(field("Heading"), { target: { value: "Kit" } });
    fireEvent.change(field("On the Feed for"), { target: { value: "custom" } });
    fireEvent.change(field("Until"), { target: { value: "2027-01-08T18:20" } });
    expect(field("Until").min).toBe("2026-12-14T12:00");
    expect(screen.getByText("Comes off the Feed Fri 8 Jan, 18:20. It stays in the Calendar.")).toBeInTheDocument();
    post();
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(svc.postAnnouncement.mock.calls[0][1].expiresAt).toEqual(at(2027, 1, 8, 18, 20));
  });

  it("aTimeInThePastCannotBePosted", () => {
    open(null);
    fireEvent.change(field("Heading"), { target: { value: "Kit" } });
    fireEvent.change(field("On the Feed for"), { target: { value: "custom" } });
    fireEvent.change(field("Until"), { target: { value: "2026-12-13T09:00" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a time in the future for it to come off the Feed.");
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
  });

  it("aDatabaseErrorShowsUnderSaveAndKeepsTheForm", async () => {
    svc.postAnnouncement.mockRejectedValue(new Error("Only your club’s coaches can post announcements."));
    const done = open(null);
    fireEvent.change(field("Heading"), { target: { value: "Kit" } });
    post();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the announcement. Only your club’s coaches can post announcements.");
    expect(field("Heading").value).toBe("Kit");
    expect(done).not.toHaveBeenCalled();
  });

  it("guardWarnsWhileThereAreChanges", () => {
    open(null);
    expect(guard).toHaveBeenLastCalledWith(false);
    fireEvent.change(field("Heading"), { target: { value: "K" } });
    expect(guard).toHaveBeenLastCalledWith(true);
  });
});

describe("an existing announcement", () => {
  it("opensWithItsOwnEndAndNoAlertRow", async () => {
    open("a-1");
    await screen.findByDisplayValue("Kit order closes Friday");
    expect(screen.getByRole("heading", { level: 1, name: "Announcement" })).toBeInTheDocument();
    expect(screen.getByText("Sarah Lin · posted Fri 11 Dec, 18:20 · on rowers’ Feeds now")).toBeInTheDocument();
    expect(field("On the Feed for").value).toBe("custom");
    expect(field("Until").value).toBe("2026-12-18T18:20");
    expect(screen.queryByRole("checkbox", { name: "Send an alert" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("savingAnEditNeverAsksForAnAlert", async () => {
    // Saving checks the end against the clock at that moment: hold the clock at NOW, before the stored end, whatever the real day.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    try {
      const done = open("a-1");
      fireEvent.change(await screen.findByLabelText("Heading"), { target: { value: "Kit order closes Saturday" } });
      post();
      await waitFor(() => expect(done).toHaveBeenCalled());
      expect(svc.postAnnouncement).not.toHaveBeenCalled();
      expect(svc.updateAnnouncement.mock.calls[0]).toEqual([expect.anything(), "a-1", { heading: "Kit order closes Saturday", message: "Sizes to Sam.", expiresAt: stored.expiresAt, squadIds: [] }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("deleteAsks", async () => {
    const done = open("a-1");
    fireEvent.click(await screen.findByRole("button", { name: "Delete announcement" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Delete this announcement?");
    expect(screen.getByRole("dialog")).toHaveTextContent("It comes off every rower’s Feed straight away.");
    expect(svc.deleteAnnouncement).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(svc.deleteAnnouncement).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete announcement" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(svc.deleteAnnouncement).toHaveBeenCalledWith(expect.anything(), "a-1");
  });

  it("aFailedLoadShowsTheErrorAndTryAgainRetries", async () => {
    svc.loadAnnouncement.mockRejectedValueOnce(new Error("Network down."));
    open("a-1");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the announcement. Network down.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByDisplayValue("Kit order closes Friday")).toBeInTheDocument();
  });

  it("aDatabaseErrorOnDeleteShowsAndStays", async () => {
    svc.deleteAnnouncement.mockRejectedValue(new Error("Not allowed."));
    const done = open("a-1");
    fireEvent.click(await screen.findByRole("button", { name: "Delete announcement" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t delete the announcement. Not allowed.");
    expect(done).not.toHaveBeenCalled();
  });
});

describe("who is notified", () => {
  function openIn(failing = false) {
    if (failing) vi.mocked(loadMembers).mockRejectedValue(new Error("offline"));
    else vi.mocked(loadMembers).mockResolvedValue(Array.from({ length: 27 }, (_, i) => ({ id: `m${i}`, displayName: `m${i}`, side: null, gender: null, category: null })));
    const router = createMemoryRouter([{ path: "/", element: <AnnouncementEditor clubId="c-1" announcementId={null} onDone={vi.fn()} now={NOW} /> }]);
    render(<RouterProvider router={router} />);
  }

  it("showsNoLineAndNoErrorWhenTheMembersWontLoad", async () => {
    openIn(true);
    await waitFor(() => expect(loadMembers).toHaveBeenCalled());
    expect(document.querySelector(".notify-summary")).toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("newVersionSaysWhoGetsTheAlert", async () => {
    openIn();
    expect(await screen.findByText("Notifies 26 rowers (whole club) now")).toBeInTheDocument();
    expect(screen.getByText("Notifies 26 rowers (whole club) now").nextElementSibling).toBe(screen.getByRole("button", { name: "Post" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Send an alert" }));
    expect(screen.getByText("For 26 rowers (whole club) · no one is notified")).toBeInTheDocument();
  });

  it("squadsAreChosenCountedOnceAndSentAndNoneStopsThePost", async () => {
    openIn();
    fireEvent.change(field("Heading"), { target: { value: "Novice briefing" } });
    fireEvent.click(await screen.findByRole("radio", { name: "Squads" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose at least one squad.");
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    // The coach writing it (m0) rows with the Novices and isn't told; m2 is in both squads and is counted once.
    fireEvent.click(await screen.findByRole("button", { name: "Novices" }));
    expect(screen.getByText("Notifies 2 rowers (Novices) now")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Seniors" }));
    expect(screen.getByText("Notifies 3 rowers (Novices, Seniors) now")).toBeInTheDocument();
    post();
    await waitFor(() => expect(svc.postAnnouncement).toHaveBeenCalled());
    expect(svc.postAnnouncement.mock.calls[0][1].squadIds).toEqual(["q1", "q2"]);
  });

  it("goingBackToTheWholeClubSendsNoSquads", async () => {
    openIn();
    fireEvent.change(field("Heading"), { target: { value: "Kit" } });
    fireEvent.click(await screen.findByRole("radio", { name: "Squads" }));
    fireEvent.click(await screen.findByRole("button", { name: "Novices" }));
    fireEvent.click(screen.getByRole("radio", { name: "Whole club" }));
    post();
    await waitFor(() => expect(svc.postAnnouncement).toHaveBeenCalled());
    expect(svc.postAnnouncement.mock.calls[0][1].squadIds).toEqual([]);
  });

  it("squadsThatWontLoadSaySoAndTryAgain", async () => {
    vi.mocked(loadSquads).mockRejectedValueOnce(new Error("offline"));
    openIn();
    fireEvent.click(await screen.findByRole("radio", { name: "Squads" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Novices" })).toBeInTheDocument();
  });

  it("anExistingOneOpensWithItsSquads", async () => {
    svc.loadAnnouncement.mockResolvedValue({ ...stored, audience: "squads", squads: [{ id: "q2", name: "Seniors" }] });
    open("a-1");
    expect(await screen.findByRole("button", { name: "Seniors" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Novices" })).toHaveAttribute("aria-pressed", "false");
    expect(guard).toHaveBeenLastCalledWith(false);
  });
});
