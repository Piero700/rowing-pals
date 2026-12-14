import { useEffect, useRef, useState } from "react";
import {
  entryFrom,
  entryFromMilliseconds,
  millisecondsFromEntry,
  textFromEntry,
} from "../rules/durationEntry";

/**
 * A workout or test time typed as digits with the colon put in as you type (port of the iPhone's
 * DurationTextField): 5 0 0 reads "5:00"; with `allowsTenths` the decimal key adds the monitor's tenth.
 * An unreadable time ("1:75") shows red and the time it had comes back on leaving the field.
 */
export function DurationField({
  valueMs,
  onChange,
  allowsTenths = false,
  label,
  placeholder = "0:00",
  onEntryChange,
}: {
  valueMs: number | null;
  onChange: (ms: number | null) => void;
  allowsTenths?: boolean;
  label?: string;
  /** What shows while empty: "0:00", or "Auto" / "None" where empty means something. */
  placeholder?: string;
  /** What is typed, as the entry's digits ("" when empty): lets a form tell an empty box from a time it cannot read. */
  onEntryChange?: (entry: string) => void;
}) {
  const fromValue = (ms: number | null) => (ms === null ? "" : entryFromMilliseconds(ms));
  const [entry, setEntry] = useState(() => fromValue(valueMs));
  const restoreMs = useRef<number | null>(valueMs);

  const readMs = millisecondsFromEntry(entry);
  const unreadable = entry !== "" && readMs === null;

  // The screen may put a time back: follow it, unless it is only echoing what is being typed.
  useEffect(() => {
    setEntry((current) => {
      const ms = millisecondsFromEntry(current);
      if (ms === valueMs) return current;
      if (valueMs === null && (current === "" || ms === null)) return current;
      return fromValue(valueMs);
    });
  }, [valueMs]);

  const shown = textFromEntry(entry);

  function change(value: string) {
    let next: string;
    if (value.length === shown.length + 1 && value.startsWith(shown)) {
      // One key typed at the end: add it to the entry, so a leading zero the display pads in is not lost.
      next = entryFrom(entry + value.slice(shown.length), allowsTenths);
    } else if (value.length === shown.length - 1 && shown.startsWith(value)) {
      next = entry.slice(0, -1);
    } else {
      next = entryFrom(value, allowsTenths);
    }
    setEntry(next);
    onEntryChange?.(next);
    onChange(millisecondsFromEntry(next));
  }

  function leave() {
    if (!unreadable) return;
    setEntry(fromValue(restoreMs.current));
    onEntryChange?.(fromValue(restoreMs.current));
    onChange(restoreMs.current);
  }

  return (
    <input
      className={`grouped-input duration-field num${unreadable ? " duration-field-unreadable" : ""}`}
      type="text"
      inputMode={allowsTenths ? "decimal" : "numeric"}
      autoComplete="off"
      aria-label={label ?? "Time"}
      aria-invalid={unreadable}
      placeholder={placeholder}
      value={shown}
      onFocus={() => {
        restoreMs.current = readMs ?? valueMs;
      }}
      onChange={(e) => change(e.target.value)}
      onBlur={leave}
    />
  );
}
