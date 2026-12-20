/** Where the first-time tour (decision 137, part 7) remembers that someone has seen it, on this browser, like the iPhone's
 *  tour (decision 109) remembers it on the phone. One flag per site and per person, so a second person signing in on the same
 *  laptop still gets their tour. Nothing is stored in the database. */
export type TourSite = "coach" | "go";

const PREFIX = "rowingpals.tour";
/** Show the tour again: the request waits here until the page with the tour on it is showing. */
const replayKey = (site: TourSite) => `${PREFIX}.${site}.replay`;
export const seenKey = (site: TourSite, userId: string) => `${PREFIX}.${site}.seen.${userId}`;
/** Fired on the window when Show the tour again is pressed, for a tour already on the page. */
export const REPLAY_EVENT = "rowingpals-tour-replay";

function local(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** A browser that won't store anything (some private windows) counts as seen: better no tour than one on every page load. */
export function hasSeen(site: TourSite, userId: string): boolean {
  const store = local();
  if (!store) return true;
  try {
    return store.getItem(seenKey(site, userId)) === "1";
  } catch {
    return true;
  }
}

export function markSeen(site: TourSite, userId: string): void {
  try {
    local()?.setItem(seenKey(site, userId), "1");
  } catch {
    /* nowhere to keep it: the tour may show again next time */
  }
}

/** Show the tour again (Profile on the coach site, Account on /go). It shows every time this is pressed, whether or not
 *  the tour was seen before: like the iPhone's replay counter, not a cleared flag. */
export function requestReplay(site: TourSite): void {
  try {
    session()?.setItem(replayKey(site), "1");
  } catch {
    /* the event below still reaches a tour already on the page */
  }
  window.dispatchEvent(new CustomEvent(REPLAY_EVENT, { detail: site }));
}

/** Whether Show the tour again was pressed and not yet acted on. Reading it changes nothing (React may read it twice). */
export function replayAsked(site: TourSite): boolean {
  try {
    return session()?.getItem(replayKey(site)) === "1";
  } catch {
    return false;
  }
}

/** The tour has started for that request. */
export function clearReplay(site: TourSite): void {
  try {
    session()?.removeItem(replayKey(site));
  } catch {
    /* nothing kept */
  }
}
