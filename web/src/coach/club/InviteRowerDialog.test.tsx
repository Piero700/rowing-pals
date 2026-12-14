import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InviteRowerDialog, SEARCH_DELAY_MS } from "./InviteRowerDialog";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ searchRowers: vi.fn(), inviteRower: vi.fn() }));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));

const found = (id: string, displayName: string, clubName: string | null = null) => ({ id, displayName, clubName, clubIsVerified: false });

function open(extra: Partial<React.ComponentProps<typeof InviteRowerDialog>> = {}) {
  const props = { clubName: "Riverside BC", myId: "me", memberIds: new Set(["u-in"]), invitedIds: new Set(["u-sent"]), onInvited: vi.fn(), onClose: vi.fn(), ...extra };
  render(<InviteRowerDialog {...props} />);
  return props;
}
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS + 1); });

beforeEach(() => {
  vi.useFakeTimers();
  svc.searchRowers.mockReset();
  svc.inviteRower.mockReset().mockResolvedValue(undefined);
  svc.searchRowers.mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe("InviteRowerDialog", () => {
  it("searchWaitsForAPauseInTyping", async () => {
    open();
    await settle();
    expect(svc.searchRowers).toHaveBeenCalledTimes(1);
    for (const text of ["a", "an", "ann"]) fireEvent.change(screen.getByRole("searchbox", { name: "Search rowers" }), { target: { value: text } });
    await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS - 50); });
    expect(svc.searchRowers).toHaveBeenCalledTimes(1);
    await settle();
    expect(svc.searchRowers).toHaveBeenCalledTimes(2);
    expect(svc.searchRowers).toHaveBeenLastCalledWith(expect.anything(), "ann", "me");
  });

  it("aSlowOlderAnswerNeverReplacesANewerOne", async () => {
    let answerOld: (v: unknown[]) => void = () => {};
    svc.searchRowers.mockImplementationOnce(() => new Promise((r) => { answerOld = r; }));
    svc.searchRowers.mockResolvedValueOnce([found("u-new", "Newer Result")]);
    open();
    await settle(); // the first search is out, unanswered
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rowers" }), { target: { value: "new" } });
    await settle();
    expect(screen.getByText("Newer Result")).toBeInTheDocument();
    await act(async () => { answerOld([found("u-old", "Older Result")]); });
    expect(screen.queryByText("Older Result")).toBeNull();
    expect(screen.getByText("Newer Result")).toBeInTheDocument();
  });

  it("peopleAlreadyInTheClubAreNotListedAndAnInvitedOneSaysInvited", async () => {
    svc.searchRowers.mockResolvedValue([found("u-in", "Already Member"), found("u-sent", "Already Invited", "Tyne RC"), found("u-new", "Fresh Face")]);
    open();
    await settle();
    expect(screen.queryByText("Already Member")).toBeNull();
    expect(screen.getByRole("button", { name: "Invited Already Invited" })).toHaveTextContent("Invited");
    expect(screen.getByText("Tyne RC")).toBeInTheDocument();
    expect(screen.getByText("No club")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Invited Already Invited" }));
    expect(svc.inviteRower).not.toHaveBeenCalled();
  });

  it("invitingSendsTheInviteAndTellsThePage", async () => {
    svc.searchRowers.mockResolvedValue([found("u-new", "Fresh Face")]);
    const props = open();
    await settle();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Invite Fresh Face" })); });
    expect(svc.inviteRower).toHaveBeenCalledWith(expect.anything(), "u-new");
    expect(props.onInvited).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Invited Fresh Face" })).toBeInTheDocument();
  });

  it("aRefusedInviteShowsTheDatabaseWords", async () => {
    svc.searchRowers.mockResolvedValue([found("u-new", "Fresh Face")]);
    svc.inviteRower.mockRejectedValue(new Error("They’re already in the club."));
    open();
    await settle();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Invite Fresh Face" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("They’re already in the club.");
    expect(screen.getByRole("button", { name: "Invite Fresh Face" })).toBeInTheDocument();
  });

  it("emptyStatesFollowWhatWasTyped", async () => {
    open();
    await settle();
    expect(screen.getByText("Search for a rower by name.")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rowers" }), { target: { value: "zzz" } });
    await settle();
    expect(screen.getByText("No rowers match that name.")).toBeInTheDocument();
  });

  it("escapeClosesAndTheSearchBoxHasFocus", async () => {
    const props = open();
    expect(screen.getByRole("searchbox", { name: "Search rowers" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
