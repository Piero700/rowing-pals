import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  dumbbell: <path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" />,
  stopwatch: (<><circle cx="12" cy="13" r="7" /><path d="M12 13V9M9.5 3h5M12 3v3" /></>),
  water: <path d="M2 9c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 6-1M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 6-1" />,
  rankings: <path d="M5 20v-7h4v7M10 20V7h4v13M15 20v-10h4v10" />,
  flag: <path d="M5 21V4M5 4h13l-3 4 3 4H5" />,
  calendar: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  boat: (<><path d="M2 15h20l-3 4H5z" /><path d="M12 4v11M12 4l6 8h-6" /></>),
  chevronRight: <path d="M9 5l7 7-7 7" />,
  chevronLeft: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  share: (<><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v8h14v-8" /></>),
  peopleCheck: (<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.5 2.7-6 6-6 1.5 0 2.8.5 3.8 1.4" /><path d="M14.5 18.5l2.5 2.5 4.5-5" /></>),
  pencil: <path d="M4 20l1-4L16 5l3 3L8 19z" />,
  megaphone: (<><path d="M3 10v4h4l8 5V5l-8 5z" /><path d="M18 9a4 4 0 0 1 0 6" /></>),
};

export type CalIconName = keyof typeof PATHS;

/** An outline icon; stroke follows the text colour, size is set by the class the caller gives. */
export function CalIcon({ name, className = "cal-icon", weight = 1.75 }: { name: CalIconName; className?: string; weight?: number }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
