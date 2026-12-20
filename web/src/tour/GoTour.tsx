import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { Tour } from "./Tour";
import { hasSeen, markSeen, clearReplay, REPLAY_EVENT, replayAsked } from "./tourStore";
import { goTourSteps, type TourStep } from "./tourSteps";
import { STARTS_BY_ITSELF, useTourUser } from "./useTourUser";

/** A moment for the week to draw before the tour covers it, as the iPhone's tour waits (decision 109). */
export const START_DELAY_MS = 700;

/** /go's first-time tour, on Your week: your week, answering, To do and your club. It starts by itself once per person when
 *  the week has loaded, and again after Account's Show the tour again (which comes back to the week). */
export function GoTour({ ready, club, client, startsByItself = STARTS_BY_ITSELF }: {
  /** The week and its club extras have loaded (or failed), so the cards have something to point at. */
  ready: boolean;
  /** The club's extras (To do, Your club) are there: the migration has run. */
  club: boolean;
  client?: SupabaseClient;
  startsByItself?: boolean;
}) {
  const userId = useTourUser(client);
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [asked, setAsked] = useState(() => replayAsked("go"));

  useEffect(() => {
    const onReplay = (e: Event) => {
      if ((e as CustomEvent).detail === "go") setAsked(true);
    };
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_EVENT, onReplay);
  }, []);

  useEffect(() => {
    if (steps || !ready) return;
    if (!asked && (!startsByItself || !userId || hasSeen("go", userId))) return;
    // Asked for or not, it waits a moment, so To do and Your club have come in.
    const t = setTimeout(() => {
      setAsked(false);
      clearReplay("go");
      // To do and Your club draw nothing when they have nothing to show: their cards are left out then.
      setSteps(goTourSteps({
        club,
        todo: document.querySelector(".go-todo") !== null,
        yourClub: document.querySelector('section[aria-labelledby="go-club-heading"]') !== null,
      }));
    }, START_DELAY_MS);
    return () => clearTimeout(t);
  }, [steps, ready, asked, startsByItself, userId, club]);

  const onClose = useCallback(() => {
    setSteps(null);
    setAsked(false);
    clearReplay("go");
    if (userId) markSeen("go", userId);
  }, [userId]);

  if (!steps) return null;
  return <Tour steps={steps} look="go" onClose={onClose} />;
}
