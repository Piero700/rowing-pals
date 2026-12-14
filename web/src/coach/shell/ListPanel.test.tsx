import { act, fireEvent, render, screen } from "@testing-library/react";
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
