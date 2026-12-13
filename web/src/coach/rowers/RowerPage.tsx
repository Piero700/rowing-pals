import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import type { RosterData } from "../predictions/rosterData";
import type { WeekStart } from "../rules/calendarRules";
import type { RegisterMark } from "../rules/calendarTypes";
import * as Rules from "../rules/coachingRules";
import type { CoachRower } from "../rules/coachingRules";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { EnteredScores } from "./EnteredScores";
import { ZoneMixBar } from "./charts/ZoneMixBar";
import { VolumeBars } from "./charts/VolumeBars";
import { rowerDetail } from "./rowerDetail";
import { AttendanceStrip, EffortCard, FlagCard, Identity, marksTrailing, PostsGrid, Section, TestsCard, WeekStats } from "./RowerSections";
import { athleteDetails, clubTests, coachEnteredBests, rowerPosts, rowerTests, termMarks, type AthleteDetail, type DeclaredBestRow, type PostTile } from "./rowersService";
import { catalogue, testLines, type TestLine } from "./testLines";

interface Extras {
  details: AthleteDetail | null;
  tests: TestLine[];
  posts: PostTile[];
  marks: RegisterMark[];
  span: string;
  entered: DeclaredBestRow[];
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** One rower, as their coach sees them (CoachRower, decisions 35, 39, 40): read-only. Who they are with their age,
 *  bodyweight and whether the account is private; anything flagged; this week; eight weeks of volume; the last four
 *  weeks' zone mix; effort over eight weeks; their tests with watts and W/kg; this term's register marks; and their
 *  latest posts' photos. What comes from the roster read already on the page shows at once; the rest follows. Only what
 *  the database returns is shown: a junior's bodyweight and private posts never reach the page (decisions 106, 107). */
export function RowerPage(
  { rower, data, startsOn, asOf, clubId, client, onScoresChanged }:
  { rower: CoachRower; data: RosterData; startsOn: WeekStart; asOf: Date; clubId: string; client?: SupabaseClient; onScoresChanged?: () => Promise<void> },
) {
  const detail = useMemo(() => rowerDetail(data, rower.id, asOf, startsOn), [data, rower.id, asOf, startsOn]);
  const [extras, setExtras] = useState<Extras | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    setExtras(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [details, posts, rows, club, marked, entered] = await Promise.all([
          // Age and weight are extra, as on the iPhone (`try?`): without them the page shows no age or weight chips.
          athleteDetails(supabase, [rower.id]).catch((): Record<string, AthleteDetail> => ({})),
          rowerPosts(supabase, rower.id),
          rowerTests(supabase, rower.id),
          clubTests(supabase, clubId),
          // Attendance is extra: if it can't be read, the page still shows.
          termMarks(supabase, clubId, rower.id, asOf),
          // Empty before the coach-entered-bests migration; any other failure shows the page's error with Try again.
          coachEnteredBests(supabase, rower.id),
        ]);
        if (current) setExtras({ details: details[rower.id] ?? null, tests: testLines(rows, catalogue(club)), posts, marks: marked.marks, span: marked.span, entered });
      } catch (e) {
        if (current) setError(`Couldn’t load this rower. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, rower.id, asOf, tries]);

  const weightKg = extras?.details?.weightKg ?? null;
  const age = extras?.details?.birthDate ? Rules.age(extras.details.birthDate, asOf) : null;

  return (
    <article className="rp-page" aria-label={rower.displayName}>
      <Identity rower={rower} age={age} weightKg={weightKg} />
      <div className="rp-columns">
        <div className="rp-column">
          {rower.flags.map((flag) => <FlagCard key={flag.type} flag={flag} />)}
          <WeekStats rower={rower} />
          <Section title="Weekly volume · 8 weeks">
            <div className="rp-card"><VolumeBars weeks={detail.weeklyMetres} weekStarts={detail.weekStarts} /></div>
          </Section>
          <Section title="Zone mix · last 4 weeks">
            <div className="rp-card"><ZoneMixBar shares={detail.zoneMix} /></div>
          </Section>
        </div>
        <div className="rp-column">
          <Section title="Effort trend"><EffortCard rower={rower} detail={detail} /></Section>
          {error && (
            <div className="cal-error-row">
              <p className="cal-error" role="alert">{error}</p>
              <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
            </div>
          )}
          {!extras && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
          {extras && (
            <>
              <Section title="Tests">
                <TestsCard lines={extras.tests} weightKg={weightKg} rowerId={rower.id} />
                <Link className="rp-add-score" to={links.newTestScore(rower.id)}>Add a test score</Link>
              </Section>
              {extras.entered.length > 0 && (
                <Section title="Scores entered by coaches">
                  <EnteredScores bests={extras.entered} rowerName={rower.displayName} today={asOf} client={client ?? getSupabase()}
                    onChanged={() => (onScoresChanged ? void onScoresChanged() : setTries((n) => n + 1))} />
                </Section>
              )}
              {extras.marks.length > 0 && (
                <Section title={`Attendance · ${extras.span}`} trailing={marksTrailing(extras.marks)}>
                  <AttendanceStrip marks={extras.marks} />
                </Section>
              )}
              <Section title="Posts"><PostsGrid posts={extras.posts} rowerId={rower.id} /></Section>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
