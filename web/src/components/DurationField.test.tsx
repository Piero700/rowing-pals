import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { DurationField } from "./DurationField";

/** Types one key at a time at the end of whatever the field shows, as a keyboard does. */
function type(input: HTMLElement, keys: string) {
  for (const key of keys) fireEvent.change(input, { target: { value: (input as HTMLInputElement).value + key } });
}

function Harness({ start = null, onChange }: { start?: number | null; onChange?: (ms: number | null) => void }) {
  const [ms, setMs] = useState<number | null>(start);
  return (
    <DurationField
      valueMs={ms}
      onChange={(v) => {
        setMs(v);
        onChange?.(v);
      }}
    />
  );
}

test("typingDigitsAddsColon", () => {
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  const input = screen.getByRole("textbox");
  type(input, "701");
  expect(input).toHaveValue("7:01");
  expect(onChange).toHaveBeenLastCalledWith(421_000);
});

test("unreadableShowsRedAndRestoresOnBlur", () => {
  const onChange = vi.fn();
  render(<Harness start={300_000} onChange={onChange} />);
  const input = screen.getByRole("textbox");
  expect(input).toHaveValue("5:00");
  fireEvent.change(input, { target: { value: "" } });
  type(input, "175");
  expect(input).toHaveValue("1:75");
  expect(input).toHaveAttribute("aria-invalid", "true");
  fireEvent.blur(input);
  expect(input).toHaveValue("5:00");
  expect(input).toHaveAttribute("aria-invalid", "false");
  expect(onChange).toHaveBeenLastCalledWith(300_000);
});

test("usesTheNumberPadAndTabularNumerals", () => {
  render(<Harness />);
  const input = screen.getByRole("textbox");
  expect(input).toHaveAttribute("inputmode", "numeric");
  expect(input).toHaveClass("num");
});
