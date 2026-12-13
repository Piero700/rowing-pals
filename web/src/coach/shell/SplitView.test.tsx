import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { SplitView } from "./SplitView";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));

test("wideShowsBoth", () => {
  wide = true;
  render(<SplitView list={<p>the list</p>} detail={<p>the detail</p>} onBack={() => {}} />);
  expect(screen.getByText("the list")).toBeInTheDocument();
  expect(screen.getByText("the detail")).toBeInTheDocument();
});

test("narrowShowsDetailOverListWithBack", () => {
  wide = false;
  const onBack = vi.fn();
  render(<SplitView list={<p>the list</p>} detail={<p>the detail</p>} onBack={onBack} />);
  expect(screen.queryByText("the list")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(onBack).toHaveBeenCalled();
});

test("narrowWithoutDetailShowsList", () => {
  wide = false;
  render(<SplitView list={<p>the list</p>} detail={null} onBack={() => {}} />);
  expect(screen.getByText("the list")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
});
