import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotesTab } from "./NotesTab";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  practiceNote: vi.fn(), notepadNote: vi.fn(), loadRowerNotes: vi.fn(), addRowerNote: vi.fn(), updateRowerNote: vi.fn(), deleteRowerNote: vi.fn(),
}));
vi.mock("./sessionService", () => svc);

const rowers = [{ id: "jack", name: "Jack Smith" }, { id: "jo", name: "Jo Reed" }, { id: "ann", name: "Ann Archer" }];
const store = { load: vi.fn(), save: vi.fn() };
const note = { id: "n-1", rowerId: "jack", authorId: "pat", text: "Late catch", createdAt: new Date(2026, 11, 15, 18, 2) };

async function open(canManage = false, workoutId: string | null = null) {
  render(<RouterProvider router={createMemoryRouter([{ path: "/", element: (
    <NotesTab source={{ practiceId: "p-1", workoutId }} rowers={rowers} myId="me" canManage={canManage} people={new Map([["pat", "Pat"]])} />
  ) }])} />);
  return (await screen.findByRole("textbox", { name: "Session note" })) as HTMLTextAreaElement;
}
const type = (box: HTMLTextAreaElement, value: string) => fireEvent.change(box, { target: { value, selectionStart: value.length, selectionEnd: value.length } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save note" }));

beforeEach(() => {
  for (const f of [...Object.values(svc), store.load, store.save]) f.mockReset();
  store.load.mockResolvedValue({ text: "Windy.", stamp: "t1", by: "pat" });
  store.save.mockImplementation(async (text: string) => ({ saved: true, version: { text, stamp: "t2", by: "me" } }));
  svc.practiceNote.mockReturnValue(store);
  svc.notepadNote.mockReturnValue(store);
  svc.loadRowerNotes.mockResolvedValue([]);
  svc.addRowerNote.mockResolvedValue(undefined);
  svc.updateRowerNote.mockResolvedValue(undefined);
  svc.deleteRowerNote.mockResolvedValue(undefined);
});

describe("the session's note", () => {
  it("saysOnlyCoachesReadItAndSavesOverTheVersionItStartedFrom", async () => {
    const box = await open();
    expect(screen.getByText("Only coaches can read this.")).toBeInTheDocument();
    type(box, "Windy. Good starts.");
    save();
    await screen.findByRole("button", { name: "Saved ✓" });
    expect(store.save).toHaveBeenCalledWith("Windy. Good starts.", { text: "Windy.", stamp: "t1", by: "pat" });
    expect(svc.addRowerNote).not.toHaveBeenCalled();
  });

  it("anErgSessionsNoteIsItsNotepads", async () => {
    await open(false, "w-1");
    expect(svc.notepadNote).toHaveBeenCalledWith({ tag: "client" }, "w-1");
  });

  it("choosingARowerWithTheKeyboardCopiesThatParagraphOnceSaved", async () => {
    const box = await open();
    type(box, "Windy.\n@j");
    const list = screen.getByRole("listbox", { name: "Rowers" });
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["Jack Smith", "Jo Reed"]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "ArrowUp" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("Windy.\n@Jack Smith ");
    expect(screen.queryByRole("listbox")).toBeNull();
    type(box, "Windy.\n@Jack Smith rushed the slide");
    expect(screen.getByText("Saving copies a paragraph to Jack Smith.")).toBeInTheDocument();
    expect(svc.addRowerNote).not.toHaveBeenCalled();
    save();
    await waitFor(() => expect(svc.addRowerNote).toHaveBeenCalledWith({ tag: "client" }, "jack", "@Jack Smith rushed the slide", { practiceId: "p-1", workoutId: null }));
    // Saving again doesn't copy it twice.
    type(box, "Windy.\n@Jack Smith rushed the slide\nMore");
    save();
    await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
    expect(svc.addRowerNote).toHaveBeenCalledTimes(1);
  });

  it("escapeClosesTheList", async () => {
    const box = await open();
    type(box, "@j");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(box.value).toBe("@j");
  });

  it("aCopyThatFailsIsTriedAgainWithoutSavingTheNoteTwice", async () => {
    svc.addRowerNote.mockRejectedValueOnce(new Error("Offline"));
    const box = await open();
    type(box, "@an");
    fireEvent.mouseDown(screen.getByRole("option", { name: "Ann Archer" }));
    type(box, "@Ann Archer good");
    save();
    expect(await screen.findByText("The note is saved, but it couldn’t be copied to Ann Archer. Offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/couldn’t be copied/)).toBeNull());
    expect(svc.addRowerNote).toHaveBeenCalledTimes(2);
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it("anotherCoachsNoteIsNeverWrittenOver", async () => {
    store.save.mockResolvedValueOnce({ saved: false, version: { text: "Pat’s words", stamp: "t9", by: "pat" } });
    const box = await open();
    type(box, "My words");
    save();
    expect(await screen.findByText(/^Pat saved this note while you were writing/)).toBeInTheDocument();
    expect(screen.getByText("Pat’s words")).toBeInTheDocument();
    expect(box.value).toBe("My words");
    fireEvent.click(screen.getByRole("button", { name: "Put theirs above mine" }));
    expect(box.value).toBe("Pat’s words\n\nMy words");
    save();
    await waitFor(() => expect(store.save).toHaveBeenLastCalledWith("Pat’s words\n\nMy words", { text: "Pat’s words", stamp: "t9", by: "pat" }));
  });

  it("leavingAsksOnceThereAreNotesAboutRowersToo", async () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    svc.loadRowerNotes.mockResolvedValue([note, { ...note, id: "n-2", rowerId: "jo" }]);
    const box = await open(true);
    await screen.findByRole("link", { name: "Jo Reed" });
    type(box, "Not saved yet");
    fireEvent.click(screen.getByRole("link", { name: "Jo Reed" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(box.value).toBe("Not saved yet");
    ask.mockRestore();
  });

  it("aSaveWhoseAnswerWasLostStillCopies", async () => {
    store.save.mockImplementationOnce(async (text: string) => ({ saved: false, version: { text, stamp: "t2", by: "me" } }));
    const box = await open();
    type(box, "@an");
    fireEvent.keyDown(box, { key: "Enter" });
    type(box, "@Ann Archer good");
    save();
    await waitFor(() => expect(svc.addRowerNote).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/saved this note while/)).toBeNull();
  });

  it("aFailedSaveKeepsTheText", async () => {
    store.save.mockRejectedValue(new Error("Offline"));
    const box = await open();
    type(box, "Mine");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the note. Offline");
    expect(box.value).toBe("Mine");
  });
});

describe("notes about rowers", () => {
  it("anotherCoachsNoteIsReadOnlyUnlessYouRunTheClub", async () => {
    svc.loadRowerNotes.mockResolvedValue([note]);
    await open();
    const item = (await screen.findByText("Late catch")).closest("li")!;
    expect(item).toHaveTextContent("Pat · Tue 15 Dec 18:02");
    expect(within(item).getByRole("link", { name: "Jack Smith" })).toHaveAttribute("href", "/rowers/jack");
    expect(within(item).queryByRole("button")).toBeNull();
  });

  it("editAndDelete", async () => {
    svc.loadRowerNotes.mockResolvedValue([note]);
    await open(true);
    fireEvent.click(await screen.findByRole("button", { name: "Edit the note about Jack Smith" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Note about Jack Smith" }), { target: { value: "Better catch" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateRowerNote).toHaveBeenCalledWith({ tag: "client" }, "n-1", "Better catch"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete the note about Jack Smith" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteRowerNote).toHaveBeenCalledWith({ tag: "client" }, "n-1"));
  });
});
