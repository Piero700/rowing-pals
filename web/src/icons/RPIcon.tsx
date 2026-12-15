import type { ReactNode } from "react";
import { RP_ICONS, type RPIconName } from "./rpIcons";

/** The stroke on the 24 grid: the app's `Tokens.Icon.stroke` for its regular sizes. */
export const ICON_STROKE = 1.9;

interface FrameProps {
  className: string;
  weight?: number;
  /** Said by a screen reader; without it the icon is decoration. */
  label?: string;
  children: ReactNode;
}

/** The outline every icon is drawn in: round caps and joins in the text's colour, sized by the caller's class. */
export function IconFrame({ className, weight = ICON_STROKE, label, children }: FrameProps) {
  return (
    <svg
      className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight}
      strokeLinecap="round" strokeLinejoin="round" focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {children}
    </svg>
  );
}

/** One of the app's icons (decisions 80, 129): the same drawing as the iPhone's `RPIconView`. */
export function RPIcon({ name, ...frame }: { name: RPIconName } & Omit<FrameProps, "children">) {
  return <IconFrame {...frame}>{RP_ICONS[name]}</IconFrame>;
}
