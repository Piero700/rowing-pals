import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Tour } from "./Tour";
import type { TourStep } from "./tourSteps";

const steps: TourStep[] = [
  { id: "a", title: "First part", body: "What the first part is for.", targets: ["#first"] },
  { id: "b", title: "Second part", body: "What the second part is for.", targets: ["#missing", "#second"] },
  { id: "c", title: "Last part", body: "Nothing to point at.", targets: ["#nowhere"] },
];

function drawn(el: HTMLElement, box: { top: number; left: number; width: number; height: number }) {
  el.getBoundingClientRect = () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON: () => box });
}

function Page({ onClose, onStep }: { onClose: (how: string) => void; onStep?: (s: TourStep) => void }) {
  return (
    <div>
      <button type="button">Before</button>
      <section id="first">First</section>
      <section id="second">Second</section>
      <Tour steps={steps} look="go" onClose={onClose} onStep={onStep} />
    </div>
  );
}

afterEach(() => vi.useRealTimers());

describe("Tour", () => {
  it("walksTheCardsWithBackNextAndDone", () => {
    const onClose = vi.fn();
    const onStep = vi.fn();
    render(<Page onClose={onClose} onStep={onStep} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName("1 of 3 First part");
    expect(dialog).toHaveAccessibleDescription("What the first part is for.");
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(onStep).toHaveBeenLastCalledWith(steps[0]);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("2 of 3 Second part");
    expect(onStep).toHaveBeenLastCalledWith(steps[1]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("1 of 3 First part");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("3 of 3 Last part");
    // The last card has Done and no Skip.
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledWith("done");
  });

  it("skipAndEscapeSkip", () => {
    const onClose = vi.fn();
    render(<Page onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onClose).toHaveBeenLastCalledWith("skip");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenLastCalledWith("skip");
  });

  it("focusMovesIntoTheCardStaysThereAndGoesBack", () => {
    const { rerender } = render(
      <div>
        <button type="button">Before</button>
        <section id="first">First</section>
      </div>,
    );
    const before = screen.getByRole("button", { name: "Before" });
    before.focus();
    const tour = <Tour steps={steps} look="coach" onClose={vi.fn()} />;
    rerender(
      <div>
        <button type="button">Before</button>
        <section id="first">First</section>
        {tour}
      </div>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveFocus();
    // Everything beside the tour can't be reached.
    expect(before).toHaveAttribute("inert");
    expect(screen.getByText("First")).toHaveAttribute("inert");

    // Tab goes round the card's buttons.
    const next = screen.getByRole("button", { name: "Next" });
    const skip = screen.getByRole("button", { name: "Skip" });
    next.focus();
    fireEvent.keyDown(next, { key: "Tab" });
    expect(skip).toHaveFocus();
    fireEvent.keyDown(skip, { key: "Tab", shiftKey: true });
    expect(next).toHaveFocus();

    fireEvent.click(next);
    expect(screen.getByRole("dialog")).toHaveFocus();

    rerender(
      <div>
        <button type="button">Before</button>
        <section id="first">First</section>
      </div>,
    );
    expect(before).not.toHaveAttribute("inert");
    expect(before).toHaveFocus();
  });

  it("pointsAtTheDrawnPartOrSitsInTheMiddle", () => {
    vi.useFakeTimers();
    render(<Page onClose={vi.fn()} />);
    // Not drawn yet: no hole, the whole page dims.
    expect(document.querySelector(".tour-hole")).toBeNull();
    expect(document.querySelector(".tour-scrim")).not.toBeNull();
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "middle");

    drawn(document.getElementById("first") as HTMLElement, { top: 100, left: 10, width: 180, height: 28 });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    const hole = document.querySelector<HTMLElement>(".tour-hole");
    expect(hole).not.toBeNull();
    expect(hole?.style.top).toBe("100px");
    expect(hole?.style.width).toBe("180px");
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "right");

    // The second card's first choice isn't on the page: it points at the next.
    drawn(document.getElementById("second") as HTMLElement, { top: 300, left: 200, width: 600, height: 100 });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(document.querySelector<HTMLElement>(".tour-hole")?.style.top).toBe("300px");
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "below");
  });
});
