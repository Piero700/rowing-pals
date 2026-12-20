import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { radioKeys, radioTabIndex } from "./radioKeys";

function Group() {
  const [on, setOn] = useState("Green");
  return (
    <div role="radiogroup" aria-label="Flag" onKeyDown={radioKeys}>
      {["Green", "Amber", "Red"].map((f) => (
        <button key={f} type="button" role="radio" aria-checked={on === f} tabIndex={radioTabIndex(on === f)} onClick={() => setOn(f)}>{f}</button>
      ))}
    </div>
  );
}

test("theArrowKeysMoveAndChooseAndOnlyTheChosenOneIsATabStop", () => {
  render(<Group />);
  const green = screen.getByRole("radio", { name: "Green" });
  expect(green).toHaveAttribute("tabindex", "0");
  expect(screen.getByRole("radio", { name: "Amber" })).toHaveAttribute("tabindex", "-1");
  green.focus();
  fireEvent.keyDown(green, { key: "ArrowRight" });
  const amber = screen.getByRole("radio", { name: "Amber" });
  expect(amber).toHaveFocus();
  expect(amber).toHaveAttribute("aria-checked", "true");
  fireEvent.keyDown(amber, { key: "End" });
  expect(screen.getByRole("radio", { name: "Red" })).toHaveAttribute("aria-checked", "true");
  fireEvent.keyDown(screen.getByRole("radio", { name: "Red" }), { key: "ArrowRight" });
  expect(screen.getByRole("radio", { name: "Green" })).toHaveFocus();
});
