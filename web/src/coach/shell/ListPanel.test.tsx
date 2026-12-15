import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { ListPanel } from "./ListPanel";

function setWidth(px: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: px });
}
afterEach(() => setWidth(1024));

const list = <div data-testid="list">Rowers</div>;
const panel = <div data-testid="panel"><button>Inside</button></div>;

it("showsListAndPanelSideBySideWhenTheWindowIs1400Wide", () => {
  setWidth(1400);
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => {}} />);
  expect(screen.getByTestId("list")).toBeInTheDocument();
  expect(screen.getByTestId("panel")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector(".list-panel")).toHaveClass("list-panel-side");
});

it("stacksThePanelAfterTheListAt1000", () => {
  setWidth(1000);
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => {}} />);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector(".list-panel")).toHaveClass("list-panel-stack");
  const order = screen.getByTestId("list").compareDocumentPosition(screen.getByTestId("panel"));
  expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("opensThePanelAsADialogUnder900AndReturnsFocusOnEscape", () => {
  setWidth(800);
  const onClose = vi.fn();
  const opener = document.createElement("button");
  document.body.appendChild(opener);
  opener.focus();
  const { unmount } = render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={onClose} />);
  const dialog = screen.getByRole("dialog", { name: "Rower" });
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

it("closesTheOverlayOnTheBrowsersBack", () => {
  setWidth(800);
  const onClose = vi.fn();
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={onClose} />);
  act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("closesTheOverlayFromItsBackButton", () => {
  setWidth(800);
  const onClose = vi.fn();
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={onClose} />);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it.each([1400, 1000, 800])("rendersOnlyTheListWhenThereIsNoPanelAt%i", (w) => {
  setWidth(w);
  render(<ListPanel list={list} panel={null} panelLabel="Rower" onClose={() => {}} />);
  expect(screen.getByTestId("list")).toBeInTheDocument();
  expect(screen.queryByTestId("panel")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
});

function Harness({ onClosed }: { onClosed: () => void }) {
  const [open, setOpen] = useState(true);
  return <ListPanel list={list} panel={open ? panel : null} panelLabel="Rower" onClose={() => { onClosed(); setOpen(false); }} />;
}

it("popsItsHistoryEntryOnceWhenEscapeClosesIt", () => {
  vi.useFakeTimers();
  setWidth(800);
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  const onClosed = vi.fn();
  render(<Harness onClosed={onClosed} />);
  fireEvent.keyDown(document, { key: "Escape" });
  act(() => { vi.runAllTimers(); });
  expect(onClosed).toHaveBeenCalledTimes(1);
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
  vi.useRealTimers();
});

it("popsItsHistoryEntryOnceWhenTheBackButtonClosesIt", () => {
  vi.useFakeTimers();
  setWidth(800);
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  render(<Harness onClosed={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  act(() => { vi.runAllTimers(); });
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
  vi.useRealTimers();
});

it("doesNotPopAgainWhenTheBrowsersBackClosedIt", () => {
  vi.useFakeTimers();
  setWidth(800);
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  const onClosed = vi.fn();
  render(<Harness onClosed={onClosed} />);
  act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
  act(() => { vi.runAllTimers(); });
  expect(onClosed).toHaveBeenCalledTimes(1);
  expect(back).not.toHaveBeenCalled();
  back.mockRestore();
  vi.useRealTimers();
});

it("popsItsHistoryEntryWhenTheWindowWidensWithThePanelOpen", () => {
  vi.useFakeTimers();
  setWidth(800);
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => {}} />);
  setWidth(1400);
  act(() => { window.dispatchEvent(new Event("resize")); });
  act(() => { vi.runAllTimers(); });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
  vi.useRealTimers();
});

it.each([[800, 1400], [1400, 800], [800, 1000]])("keepsWhatIsTypedInThePanelWhenTheWindowGoesFrom%iTo%i", (from, to) => {
  vi.useFakeTimers();
  setWidth(from);
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  render(<ListPanel list={list} panel={<textarea aria-label="Note" />} panelLabel="Rower" onClose={() => {}} />);
  const note = screen.getByRole("textbox", { name: "Note" });
  note.focus();
  fireEvent.change(note, { target: { value: "Rushing the slide" } });
  setWidth(to);
  act(() => { window.dispatchEvent(new Event("resize")); });
  act(() => { vi.runAllTimers(); });
  expect(screen.getByRole("textbox", { name: "Note" })).toBe(note);
  expect(note).toHaveValue("Rushing the slide");
  expect(document.activeElement).toBe(note);
  back.mockRestore();
  vi.useRealTimers();
});

it("keepsTheRoutersHistoryStateKeysWhenItPushesItsEntry", () => {
  setWidth(800);
  window.history.replaceState({ idx: 3, key: "k" }, "");
  render(<ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => {}} />);
  expect(window.history.state).toMatchObject({ idx: 3, key: "k", listPanel: true });
});

it("pushesOnlyOneEntryUnderStrictMode", () => {
  setWidth(800);
  window.history.replaceState({}, "");
  const before = window.history.length;
  render(<StrictMode><ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => {}} /></StrictMode>);
  expect(window.history.length).toBe(before + 1);
});
