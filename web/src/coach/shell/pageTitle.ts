import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const APP = "Rowing Pals Coach";

/** Each address's page, the more exact ones first. */
const PAGES: [RegExp, string][] = [
  [/^\/$/, "This week"],
  [/^\/calendar\/practice\/new/, "New session"],
  [/^\/calendar\/practice\//, "Session"],
  [/^\/calendar\/erg\/new/, "New erg session"],
  [/^\/calendar\/erg\//, "Erg session"],
  [/^\/calendar\/event\/new/, "New race or event"],
  [/^\/calendar\/event\//, "Race or event"],
  [/^\/calendar\/available/, "Who’s available"],
  [/^\/calendar\/share/, "Share week"],
  [/^\/calendar\/attendance/, "Attendance"],
  [/^\/session\//, "Session"],
  [/^\/calendar/, "This week"],
  [/^\/boats/, "Boats"],
  [/^\/workouts/, "Sessions & results"],
  [/^\/races\/./, "Race"],
  [/^\/races/, "Races"],
  [/^\/payments/, "Payments"],
  [/^\/rowers/, "Rowers"],
  [/^\/announcements/, "Announcements"],
  [/^\/club/, "Club"],
  [/^\/challenges/, "Challenges"],
  [/^\/profile/, "Profile"],
];

/** "Boats · Rowing Pals Coach". */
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
