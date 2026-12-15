import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  needs: (<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></>),
  calendar: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  boats: (<><path d="M2 15h20l-3 4H5z" /><path d="M12 4v11M12 4l6 8h-6" /></>),
  workouts: (<><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" /></>),
  rowers: (<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.5 0 4 2 4 5" /></>),
  compare: (<><path d="M4 20V10M12 20V4M20 20v-7" /></>),
  announcements: (<><path d="M3 10v4h4l8 5V5l-8 5z" /><path d="M18 9a4 4 0 0 1 0 6" /></>),
  notepad: (<><path d="M6 3h12v18H6z" /><path d="M9 8h6M9 12h6M9 16h4" /></>),
  overview: (<><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></>),
  menu: (<><path d="M4 7h16M4 12h16M4 17h16" /></>),
  club: (<><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /></>),
};

export type NavIconName = keyof typeof PATHS;

/** One outline icon per destination; stroke follows the text colour, size comes from --coach-icon-size. */
export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg className="coach-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
