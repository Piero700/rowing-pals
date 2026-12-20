import type { KeyboardEvent } from "react";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** A segment of buttons with role="radio" that behaves as a radio group: one Tab stop (the chosen one, `tabIndex` from
 *  `radioTabIndex`), and the arrow keys, Home and End move to and choose another. Put it on the radiogroup's onKeyDown. */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'));
  const at = radios.indexOf(document.activeElement as HTMLElement);
  if (at < 0 || radios.length === 0) return;
  let next: number;
  if (e.key in STEP) next = (at + STEP[e.key] + radios.length) % radios.length;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = radios.length - 1;
  else return;
  e.preventDefault();
  radios[next].focus();
  radios[next].click();
}

/** The chosen radio is the group's one Tab stop. */
export const radioTabIndex = (checked: boolean): 0 | -1 => (checked ? 0 : -1);
