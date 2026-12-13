import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSeatDrag } from "./useSeatDrag";

const onSwap = vi.fn();
const onTap = vi.fn();
let seatUnderPointer: number | null = null;

function Seats({ filled = [1, 2] }: { filled?: number[] }) {
  const { drag, bind } = useSeatDrag({ canDrag: (seat) => filled.includes(seat), onSwap, seatAt: () => seatUnderPointer });
  return (
    <div>
      {[1, 2, 3].map((seat) => (
        <button key={seat} type="button" {...bind(seat)} onClick={() => onTap(seat)}>Seat {seat}</button>
      ))}
      <output data-testid="drag">{drag ? `${drag.seat}->${drag.over}` : "none"}</output>
    </div>
  );
}

const down = (name: string) => fireEvent.pointerDown(screen.getByRole("button", { name }), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
const move = (x: number, y: number) => fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y });
const up = (x: number, y: number) => fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y });
const hold = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  onSwap.mockReset();
  onTap.mockReset();
  seatUnderPointer = null;
});
afterEach(() => vi.useRealTimers());

describe("dragging a seat", () => {
  it("dragSwapsSeats", () => {
    render(<Seats />);
    down("Seat 1");
    hold(250);
    expect(screen.getByTestId("drag")).toHaveTextContent("1->null");
    seatUnderPointer = 3;
    move(200, 12);
    expect(screen.getByTestId("drag")).toHaveTextContent("1->3");
    up(200, 12);
    expect(onSwap).toHaveBeenCalledExactlyOnceWith(1, 3);
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
  });

  it("tapAloneDoesNotDrag", () => {
    render(<Seats />);
    down("Seat 1");
    hold(100);
    up(10, 10);
    hold(500);
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
    expect(onSwap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Seat 1" }));
    expect(onTap).toHaveBeenCalledWith(1);
  });

  it("movingBeforeTheHoldEndsIsAScrollNotADrag", () => {
    render(<Seats />);
    down("Seat 1");
    move(60, 10);
    hold(400);
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
    seatUnderPointer = 3;
    up(60, 10);
    expect(onSwap).not.toHaveBeenCalled();
  });

  it("anEmptySeatCannotBePickedUp", () => {
    render(<Seats />);
    down("Seat 3");
    hold(400);
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
  });

  it("droppingOnItsOwnSeatOrNothingSwapsNothing", () => {
    render(<Seats />);
    down("Seat 1");
    hold(250);
    seatUnderPointer = 1;
    move(12, 12);
    up(12, 12);
    down("Seat 2");
    hold(250);
    seatUnderPointer = null;
    move(300, 300);
    up(300, 300);
    expect(onSwap).not.toHaveBeenCalled();
  });

  it("theClickAfterADropIsNotATap", () => {
    render(<Seats />);
    down("Seat 1");
    hold(250);
    seatUnderPointer = 2;
    move(100, 10);
    up(100, 10);
    fireEvent.click(screen.getByRole("button", { name: "Seat 1" }));
    expect(onTap).not.toHaveBeenCalled();
    hold(300);
    fireEvent.click(screen.getByRole("button", { name: "Seat 1" }));
    expect(onTap).toHaveBeenCalledWith(1);
  });

  it("onlyTheClickThatEndsTheDragIsSwallowed", () => {
    render(<Seats />);
    down("Seat 1");
    hold(250);
    seatUnderPointer = 2;
    move(100, 10);
    up(100, 10);
    fireEvent.click(screen.getByRole("button", { name: "Seat 1" }));
    expect(onTap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Seat 1" }));
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("unmountingMidDragLeavesNoTimersBehind", () => {
    const { unmount } = render(<Seats />);
    down("Seat 1");
    hold(250);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aCancelledPointerEndsTheDragWithoutSwapping", () => {
    render(<Seats />);
    down("Seat 1");
    hold(250);
    seatUnderPointer = 2;
    fireEvent.pointerCancel(window, { pointerId: 1 });
    up(100, 10);
    expect(onSwap).not.toHaveBeenCalled();
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
  });
});
