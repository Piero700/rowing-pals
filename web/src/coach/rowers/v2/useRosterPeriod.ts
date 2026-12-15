import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { datesPeriod, periodName, termPeriod, weeksPeriod, type PeriodChoice } from "../../compare/compareModel";
import type { Period } from "../../compare/compareRules";
import { compareTerms } from "../../compare/compareService";
import { isoDay } from "../../predictions/predictionHistory";
import type { ClubTerm } from "../../rules/calendarTypes";

export interface RosterPeriod {
  choice: PeriodChoice;
  choose: (choice: PeriodChoice) => void;
  /** Your dates, as typed. */
  dates: { from: string; to: string };
  setDates: (dates: { from: string; to: string }) => void;
  /** The period to show; null while a term is read, with no term, or with dates that aren't a period. */
  period: Period | null;
  /** What tells one period from another. */
  key: string;
  /** How its column headings say it: "4 wks", "this term", "1 Sep–7 Oct". */
  name: string;
  /** Why Your dates aren't a period. */
  problem: string | null;
  /** Your dates end after today and are counted to today. */
  clamped: boolean;
  termsLoading: boolean;
  termsError: string | null;
  retryTerms: () => void;
  noTerm: boolean;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The Rowers page's period: 4 weeks, this term or the coach's own dates. The club's terms are read when This term is
 *  first picked. `today` is a midnight. */
export function useRosterPeriod(clubId: string, client: SupabaseClient | undefined, today: Date): RosterPeriod {
  const [choice, choose] = useState<PeriodChoice>("weeks");
  const weeks = weeksPeriod(today);
  const [dates, setDates] = useState({ from: isoDay(weeks.from), to: isoDay(weeks.to) });
  const [terms, setTerms] = useState<ClubTerm[] | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const wantTerms = choice === "term" && terms === null;

  useEffect(() => {
    if (!wantTerms) return;
    let current = true;
    setTermsError(null);
    (async () => {
      try {
        const read = await compareTerms(client ?? getSupabase(), clubId);
        if (current) setTerms(read);
      } catch (e) {
        if (current) setTermsError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [wantTerms, client, clubId, tries]);

  const yours = datesPeriod(dates.from, dates.to, today);
  const period = choice === "weeks" ? weeks : choice === "dates" ? yours.period : terms === null ? null : termPeriod(terms, today);
  return {
    choice, choose, dates, setDates, period,
    key: period ? `${isoDay(period.from)}..${isoDay(period.to)}` : "",
    name: period ? periodName(choice, period, today) : "",
    problem: choice === "dates" ? yours.problem : null,
    clamped: choice === "dates" && yours.clamped,
    termsLoading: wantTerms && termsError === null,
    termsError: choice === "term" ? termsError : null,
    retryTerms: () => setTries((n) => n + 1),
    noTerm: choice === "term" && terms !== null && period === null,
  };
}
