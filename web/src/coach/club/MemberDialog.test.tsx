import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ines, joe, nina, pat } from "./clubFixtures";
import { MemberDialog, memberDetail } from "./MemberDialog";

const handlers = () => ({ onSave: vi.fn(), onRemove: vi.fn(), onClose: vi.fn() });

describe("MemberDialog", () => {
  it("detailSaysTheCategoryAndWhenTheyJoined", () => {
    expect(memberDetail(nina)).toMatch(/^Novice · joined Sep(t)? 2025$/);
    expect(memberDetail({ ...nina, clubJoinedAt: null })).toBe("Novice");
    expect(memberDetail(pat)).toMatch(/^Doesn’t row/);
  });

  it("cancelDropsTheChanges", () => {
    const h = handlers();
    render(<MemberDialog person={nina} myRole="owner" isMe={false} {...h} />);
    fireEvent.click(screen.getByRole("radio", { name: "Admin" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(h.onSave).not.toHaveBeenCalled();
    expect(h.onClose).toHaveBeenCalled();
  });

  it("doneWithNothingChangedSendsNothingToSave", () => {
    const h = handlers();
    render(<MemberDialog person={nina} myRole="owner" isMe={false} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(h.onSave).toHaveBeenCalledWith(null, null);
  });

  it("yourOwnDialogOffersCoachingOnlyNeverARoleOrRemoval", () => {
    render(<MemberDialog person={joe} myRole="owner" isMe {...handlers()} />);
    expect(screen.getByLabelText(/Make coach/)).toBeChecked();
    expect(screen.queryByRole("radiogroup", { name: "Club role" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove from club" })).toBeNull();
  });

  it("noRoleOrRemovalForSomeoneAtYourOwnRank", () => {
    render(<MemberDialog person={ines} myRole="co_owner" isMe={false} {...handlers()} />);
    expect(screen.queryByRole("radiogroup", { name: "Club role" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove from club" })).toBeNull();
    expect(screen.getByLabelText(/Make coach/)).toBeInTheDocument();
  });

  it("focusMovesInAndEscapeCloses", () => {
    const h = handlers();
    render(<button type="button">Manage</button>);
    render(<MemberDialog person={nina} myRole="owner" isMe={false} {...h} />);
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });
});
