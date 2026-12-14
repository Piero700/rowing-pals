import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { links } from "../../calendar/calendarLinks";
import { changeText } from "../../compare/compareRules";
import { useNotebook } from "../../notepad/useNotebook";
import { historyFrom, isShowable } from "../../predictions/predictionHistory";
import type { RosterData } from "../../predictions/rosterData";
import type { PredictionRunner } from "../../predictions/usePredictions";
import type { WeekStart } from "../../rules/calendarRules";
import { totals } from "../../rules/calendarRules";
import type { RegisterMark } from "../../rules/calendarTypes";
import * as Rules from "../../rules/coachingRules";
import type { CoachRower } from "../../rules/coachingRules";
import * as nb from "../../rules/notebookRules";
import { splitTenthsText, whenText } from "../../rules/workoutRules";
import { missingText, partsText } from "../../shared/display";
import { EnteredScores } from "../EnteredScores";
import { VolumeBars } from "../charts/VolumeBars";
import { ZoneMixBar } from "../charts/ZoneMixBar";
import { rowerDetail } from "../rowerDetail";
import { EffortCard, FlagCard, Identity, PostsGrid, Section, TestsCard, WeekStats } from "../RowerSections";
import { athleteDetails, clubTests, coachEnteredBests, rowerPosts, rowerTests, termMarks, type AthleteDetail, type DeclaredBestRow, type PostTile } from "../rowersService";
import { catalogue, testLines, type TestLine } from "../testLines";
import { PredictionExplainer } from "./PredictionExplainer";

export type RowerTab = "overview" | "training" | "tests" | "notes";

const TABS: readonly { key: RowerTab; label: string; path: string }[] = [
  { key: "overview", label: "Overview", path: "" },
  { key: "training", label: "Training", path: "/training" },
  { key: "tests", label: "Tests", path: "/tests" },
  { key: "notes", label: "Notes", path: "/notes" },
];

interface Extras {
  details: AthleteDetail | null;
  tests: TestLine[];
  posts: PostTile[];
  marks: RegisterMark[];
  entered: DeclaredBestRow[];
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The tab an address names: nothing after the rower is Overview, the add-a-score form sits on Tests, and anything
 *  else unknown is null (the page goes to Overview). */
function tabOf(pathname: string): RowerTab | null {
  const rest = pathname.split("/").filter(Boolean).slice(2).map((part) => decodeURIComponent(part));
  if (rest.length === 0) return "overview";
  const [first] = rest;
  if (first === "training" || first === "tests" || first === "notes") return first;
  return first === "test" ? "tests" : null;
}

/** One rower in the new version (decision 125): Overview, Training, Tests and Notes as links, so each has an address.
 *  The predicted 2k and the Improved card say what they are made from. Everything shown is today's section components. */
export function RowerPageV2(
  { rower, data, startsOn, asOf, clubId, client, onScoresChanged, improvedSeconds = null, runner }:
  {
    rower: CoachRower; data: RosterData; startsOn: WeekStart; asOf: Date; clubId: string; client?: SupabaseClient;
    onScoresChanged?: () => Promise<void>;
    /** The four-week change in predicted 2k, s/500m (the Rowers table's), when there is one. */
    improvedSeconds?: number | null;
    runner?: PredictionRunner;
  },
) {
  const { pathname } = useLocation();
  const tab = tabOf(pathname);
  const detail = useMemo(() => rowerDetail(data, rower.id, asOf, startsOn), [data, rower.id, asOf, startsOn]);
  const history = useMemo(
    () => historyFrom(data.sessions.filter((s) => s.user_id === rower.id), data.declaredBests.filter((b) => b.user_id === rower.id)),
    [data, rower.id],
  );
  const postIds = useMemo(() => new Set(data.sessions.filter((s) => s.user_id === rower.id).map((s) => s.id)), [data, rower.id]);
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
          athleteDetails(supabase, [rower.id]).catch((): Record<string, AthleteDetail> => ({})),
          rowerPosts(supabase, rower.id),
          rowerTests(supabase, rower.id),
          clubTests(supabase, clubId),
          termMarks(supabase, clubId, rower.id, asOf),
          coachEnteredBests(supabase, rower.id),
        ]);
        if (current) setExtras({ details: details[rower.id] ?? null, tests: testLines(rows, catalogue(club)), posts, marks: marked.marks, entered });
      } catch (e) {
        if (current) setError(`Couldn’t load this rower. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, rower.id, asOf, tries]);

  if (tab === null) return <Navigate to={links.rower(rower.id)} />;

  const weightKg = extras?.details?.weightKg ?? null;
  const age = extras?.details?.birthDate ? Rules.age(extras.details.birthDate, asOf) : null;
  const shown = rower.prediction !== null && isShowable(rower.prediction) ? rower.prediction : null;
  const attendance = extras ? totals(extras.marks) : null;

  return (
    <article className="rp-page rp-page-v2" aria-label={rower.displayName}>
      <nav className="rp-tabs" aria-label="Rower sections">
        {TABS.map((t) => (
          <Link key={t.key} className="rp-tab" to={`${links.rower(rower.id)}${t.path}`} aria-current={t.key === tab ? "page" : undefined}>{t.label}</Link>
        ))}
      </nav>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!extras && !error && tab !== "notes" && <p className="cal-note" aria-busy="true">Loading…</p>}

      {tab === "overview" && (
        <>
          <Identity rower={rower} age={age} weightKg={weightKg} />
          <div className="rp-columns">
            <div className="rp-column">
              {rower.flags.map((flag) => <FlagCard key={flag.type} flag={flag} />)}
              <WeekStats rower={rower} />
              {attendance && (
                <p className="rc-meta rp-attendance">
                  <span>Attendance this term</span> <span className="num">{partsText(attendance.attended, attendance.counted)}</span>
                </p>
              )}
            </div>
            <div className="rp-column">
              <Section title="Predicted 2k">
                <div className="rp-card">
                  <div className="rp-stat-value num">{shown ? Rules.predictionText(shown) : missingText("none", "prediction")}</div>
                  {shown && <PredictionExplainer prediction={shown} history={history} today={asOf} rowerId={rower.id} postIds={postIds} />}
                </div>
              </Section>
              {shown && improvedSeconds !== null && (
                <Section title="Improved">
                  <div className="rp-card">
                    <div className="rp-stat-value num">{changeText(improvedSeconds)}</div>
                    <p className="rc-meta">Change in predicted 2k split over the last 4 weeks.</p>
                    <PredictionExplainer prediction={shown} history={history} today={asOf} rowerId={rower.id} postIds={postIds} />
                  </div>
                </Section>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "training" && (
        <div className="rp-columns">
          <div className="rp-column">
            <Section title="Weekly volume · 8 weeks">
              <div className="rp-card"><VolumeBars weeks={detail.weeklyMetres} weekStarts={detail.weekStarts} /></div>
            </Section>
            <Section title="Zone mix · last 4 weeks">
              <div className="rp-card"><ZoneMixBar shares={detail.zoneMix} /></div>
            </Section>
          </div>
          <div className="rp-column">
            <Section title="Effort trend"><EffortCard rower={rower} detail={detail} /></Section>
            {extras && <Section title="Posts"><PostsGrid posts={extras.posts} rowerId={rower.id} /></Section>}
          </div>
        </div>
      )}

      {tab === "tests" && extras && (
        <div className="rp-column">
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
        </div>
      )}

      {tab === "notes" && <RowerNotes rowerId={rower.id} clubId={clubId} client={client} now={asOf} runner={runner} />}
    </article>
  );
}

/** The rower's line across the notebook (what NotebookRowerPage reads), newest first, with a link to that page. */
function RowerNotes({ rowerId, clubId, client, now, runner }: { rowerId: string; clubId: string; client?: SupabaseClient; now: Date; runner?: PredictionRunner }) {
  const book = useNotebook(clubId, { client, now, runner });
  const lines = book.loading || book.error ? [] : book.lines(rowerId);
  return (
    <div className="rp-column">
      <Section title="Notebook">
        {book.error && (
          <div className="cal-error-row">
            <p className="cal-error" role="alert">{book.error}</p>
            <button type="button" className="cal-text-button" onClick={book.retry}>Try again</button>
          </div>
        )}
        {book.loading && <p className="cal-note" aria-busy="true">Loading…</p>}
        {!book.loading && !book.error && (lines.length === 0
          ? <p className="rp-card rc-empty">Nothing in the notebook for this rower yet.</p>
          : (
            <ul className="rp-card rp-notes">
              {lines.map((line) => {
                const average = nb.rowAverage(line.row);
                return (
                  <li key={line.page.workout.id}>
                    <Link className="rp-note" to={links.notepad(line.page.workout.id)}>
                      <span>{line.page.workout.title}</span>
                      <span className="rc-meta num">{whenText(line.page.workout)}</span>
                      <span className="num">{average === null ? missingText("na") : splitTenthsText(average)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))}
        <Link className="rp-add-score" to={links.notebookRower(rowerId)}>Open in the notebook</Link>
      </Section>
    </div>
  );
}
