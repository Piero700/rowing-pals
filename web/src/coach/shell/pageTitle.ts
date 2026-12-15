import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const APP = "Rowing Pals Coach";

/** Each address's page, the more exact ones first. */
const PAGES: [RegExp, string][] = [
  [/^\/$/, "This week"],
  [/^\/club-overview/, "Club overview"],
  [/^\/calendar\/practice\/new/, "New session"],
  [/^\/calendar\/practice\//, "Session"],
  [/^\/calendar\/event\/new/, "New race or event"],
  [/^\/calendar\/event\//, "Race or event"],
  [/^\/calendar\/available/, "Who’s available"],
  [/^\/calendar\/share/, "Share week"],
  [/^\/calendar\/attendance/, "Attendance"],
  [/^\/calendar\/register\//, "Register"],
  [/^\/calendar/, "Calendar"],
  [/^\/boats/, "Boats"],
  [/^\/workouts/, "Erg sessions"],
  [/^\/rowers/, "Rowers"],
  [/^\/compare/, "Compare"],
  [/^\/announcements/, "Announcements"],
  [/^\/notepad\/notebook/, "Notebook"],
  [/^\/notepad/, "Notepad"],
  [/^\/club/, "Club"],
  [/^\/challenges/, "Challenges"],
  [/^\/profile/, "Profile"],
];

/** "Calendar · Rowing Pals Coach". */
export function pageTitle(pathname: string): string {
  const page = PAGES.find(([address]) => address.test(pathname))?.[1];
  return page ? `${page} · ${APP}` : APP;
}

/** Names the browser tab, and so its history, after the page open. */
export function usePageTitle(): void {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pageTitle(pathname);
    return () => {
      document.title = APP;
    };
  }, [pathname]);
}
