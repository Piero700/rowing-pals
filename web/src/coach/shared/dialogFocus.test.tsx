// The four dialogs moved onto useDialog: focus goes in, Tab stays inside, Escape closes, and focus goes back to what opened it.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { AddBoatDialog } from "../boats/AddBoatDialog";
import { ErgOrderDialog } from "../notepad/ErgOrderDialog";
import { PhotoViewer } from "../rowers/PostPhotos";
import { SharePictureDialog } from "../share/SharePictureDialog";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));

/** An Opener button that shows the dialog; `make` gets the close function. */
function open(make: (close: () => void) => ReactElement) {
  function Host() {
    const [shown, setShown] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setShown(true)}>Opener</button>
        {shown && make(() => setShown(false))}
      </>
    );
  }
  render(<Host />);
  const opener = screen.getByRole("button", { name: "Opener" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, dialog: screen.getByRole("dialog") };
}

function expectTrapAndRestore(opener: HTMLElement, dialog: HTMLElement, first: HTMLElement, last: HTMLElement) {
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  last.focus();
  fireEvent.keyDown(last, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(last);
  // Focus lost to the page behind: Tab brings it back in.
  (document.activeElement as HTMLElement).blur();
  fireEvent.keyDown(document.body, { key: "Tab" });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(document.activeElement).toBe(opener);
}

describe("AddBoatDialog", () => {
  it("trapsFocusAndGivesItBack", () => {
    const { opener, dialog } = open((close) => (
      <AddBoatDialog whenText="Sat 17 Oct · 07:00–09:00" savedBoats={[]} boats={[]} names={new Map()} available={null} cant={new Set()}
        busy={false} onAdd={() => {}} onNew={() => {}} onCancel={close} />
    ));
    expectTrapAndRestore(opener, dialog, screen.getByRole("button", { name: "Cancel" }), screen.getByRole("button", { name: "New boat" }));
  });

  it("escapeDoesNothingWhileBusy", () => {
    open((close) => (
      <AddBoatDialog whenText="x" savedBoats={[]} boats={[]} names={new Map()} available={null} cant={new Set()}
        busy onAdd={() => {}} onNew={() => {}} onCancel={close} />
    ));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("ErgOrderDialog", () => {
  it("startsOnDoneTrapsFocusAndGivesItBack", () => {
    const rowers = [{ id: "a", name: "Ann", shortName: "Ann" }, { id: "b", name: "Ben", shortName: "Ben" }];
    const { opener, dialog } = open((close) => <ErgOrderDialog rowers={rowers} onMove={() => {}} onClose={close} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Done" }));
    expectTrapAndRestore(opener, dialog, screen.getByRole("button", { name: /Ann/ }), screen.getByRole("button", { name: "Done" }));
  });
});

describe("SharePictureDialog", () => {
  it("trapsFocusAndGivesItBack", () => {
    const { opener, dialog } = open((close) => (
      <SharePictureDialog title="Share week" picture={null} filename="week.png" before={<button type="button">Option</button>} onClose={close} />
    ));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    expectTrapAndRestore(opener, dialog, screen.getByRole("button", { name: "Close" }), screen.getByRole("button", { name: "Option" }));
  });
});

describe("PhotoViewer", () => {
  it("startsOnCloseTrapsFocusKeepsItsArrowKeysAndGivesFocusBack", () => {
    const photos = [{ path: "a", bucket: "monitors" as const, caption: "One" }, { path: "b", bucket: "selfies" as const, caption: "Two" }];
    const { opener, dialog } = open((close) => <PhotoViewer photos={photos} start={0} urls={new Map()} onClose={close} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByText("Two")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(screen.getByText("One")).toBeInTheDocument();
    expectTrapAndRestore(opener, dialog, screen.getByRole("button", { name: "Close" }), screen.getByRole("button", { name: "Next photo" }));
  });
});
