import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePaymentsAccess } from "../coach/payments/usePaymentsAccess";
import { Tour } from "./Tour";
import { hasSeen, markSeen, clearReplay, REPLAY_EVENT, replayAsked } from "./tourStore";
import { coachTourSteps, type TourStep } from "./tourSteps";
import { STARTS_BY_ITSELF, useTourUser } from "./useTourUser";

/** A moment for This week to draw before the tour covers it, as the iPhone's tour waits (decision 109). */
export const START_DELAY_MS = 700;

/** The coach site's first-time tour, mounted once in the shell. It starts by itself the first time a person opens the
 *  site on This week, and again whenever Profile's Show the tour again is pressed. Each card opens its page behind it;
 *  finishing or skipping goes back to This week and remembers it for this person on this browser. */
export function CoachTour({ clubId, client, startsByItself = STARTS_BY_ITSELF }: { clubId: string; client?: SupabaseClient; startsByItself?: boolean }) {
  const userId = useTourUser(client);
  const access = usePaymentsAccess(clubId, client);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [asked, setAsked] = useState(() => replayAsked("coach"));

  // Show the tour again, pressed while the shell is up (Profile is inside it).
  useEffect(() => {
    const onReplay = (e: Event) => {
      if ((e as CustomEvent).detail === "coach") setAsked(true);
    };
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_EVENT, onReplay);
  }, []);

  // The cards are fixed when it starts: Payments only for the club's admins, once that's known.
  const start = useCallback(() => setSteps(coachTourSteps({ admin: access.admin })), [access.admin]);

  useEffect(() => {
    if (steps || !access.ready) return;
    if (asked) {
      setAsked(false);
      clearReplay("coach");
      start();
      return;
    }
    // By itself: once per person, and only on This week, so a page opened from a link (a form half typed) is never left.
    if (!startsByItself || !userId || pathname !== "/" || hasSeen("coach", userId)) return;
    const t = setTimeout(start, START_DELAY_MS);
    return () => clearTimeout(t);
  }, [steps, access.ready, asked, startsByItself, userId, pathname, start]);

  const onStep = useCallback((step: TourStep) => {
    if (step.route) navigate(step.route);
  }, [navigate]);

  const onClose = useCallback(() => {
    setSteps(null);
    setAsked(false);
    clearReplay("coach");
    if (userId) markSeen("coach", userId);
    navigate("/");
  }, [userId, navigate]);

  if (!steps) return null;
  return <Tour steps={steps} look="coach" onStep={onStep} onClose={onClose} focusAfter={'nav[aria-label="Coach"] a.coach-nav[aria-current="page"]'} />;
}
