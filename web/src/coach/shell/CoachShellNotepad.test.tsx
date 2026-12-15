import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { links } from "../calendar/calendarLinks";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/needsYouService", () => ({ loadNeedsWeek: () => new Promise(() => {}) }));
vi.mock("../notepad/NotepadPage", () => ({ NotepadPage: ({ workoutId, clubId }: { workoutId: string; clubId: string }) => <p>Notepad for {workoutId} in {clubId}</p> }));
vi.mock("../notepad/NotebookPage", () => ({ NotebookPage: ({ clubId }: { clubId: string }) => <p>Notebook for {clubId}</p> }));
vi.mock("../notepad/NotebookRowerPage", () => ({ NotebookRowerPage: ({ rowerId }: { rowerId: string }) => <p>Line for {rowerId}</p> }));

const open = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /></MemoryRouter>);

test("the notepad link opens that erg session’s notepad", () => {
  open(links.notepad("w-9"));
  expect(screen.getByText("Notepad for w-9 in c-1")).toBeInTheDocument();
});

test("the notebook link opens the notebook", () => {
  open(links.notebook);
  expect(screen.getByText("Notebook for c-1")).toBeInTheDocument();
});

test("Notepad in the side bar opens the notebook", () => {
  open("/notepad");
  expect(screen.getByText("Notebook for c-1")).toBeInTheDocument();
});

test("a name in the notebook opens that rower’s line", () => {
  open(links.notebookRower("ann"));
  expect(screen.getByText("Line for ann")).toBeInTheDocument();
});
