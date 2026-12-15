import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { durationMsText } from "../rules/coachingRules";
import { PBChart } from "./charts/PBChart";
import { asResult, enteredTests } from "./enteredTests";
import {
  allPoints, currentPB, fullDay, gainSinceFirstPB, inPeriod, metresText, pbPoints, PERIODS, shortTitle, valueText, type Period,
} from "./pbHistory";
import { clubTests, rowerName, testResults } from "./rowersService";
import { catalogue, type TestEntry } from "./testLines";

type Loaded = { test: TestEntry; name: string | null; points: ReturnType<typeof allPoints> };

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** One rower's PB history at one test (PBHistoryView, screen 10; read-only, a coach opens it from a test on the rower's
 *  page): the rower's name; the current personal best with how much faster (or further) it is than the first;
 *  3 months / 6 months / All time; "PB progression" with a panel for the chosen result, previous / next and a slider;
 *  then every result, newest first, photographed and typed in: a slower one has no PB mark. The chart, the slider, Previous and
 *  Next and a click on a PB's row all move the same chosen result. */
export function PBHistoryPage(
  { rowerId, testKey, clubId, client, now }: { rowerId: string; testKey: string; clubId: string; client?: SupabaseClient; now?: Date },
) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [period, setPeriod] = useState<Period>("all");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [asOf] = useState(() => now ?? new Date());

  useEffect(() => {
    let current = true;
    setLoaded(null);
    setError(null);
    setPickedId(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [club, name, rows, entered] = await Promise.all([
          clubTests(supabase, clubId),
          rowerName(supabase, rowerId),
          testResults(supabase, rowerId, testKey),
          enteredTests(supabase, [rowerId]),
        ]);
        const test = catalogue(club).find((t) => t.key === testKey) ?? null;
        if (!current) return;
        if (test === null) {
          setError("That test isn’t one of your club’s.");
          return;
        }
        setLoaded({ test, name, points: allPoints([...rows, ...entered.filter((e) => e.key === testKey).map(asResult)], test) });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, rowerId, testKey, tries]);

  const points = useMemo(() => loaded?.points ?? [], [loaded]);
  const shown = useMemo(() => pbPoints(points, period, asOf), [points, period, asOf]);
  const current = currentPB(points);
  const test = loaded?.test ?? null;
  const duration = test?.isDurationBased ?? false;
  // The chosen result, or the latest in view when it has fallen outside the period.
  const chosen = shown.find((p) => p.id === pickedId) ?? shown[shown.length - 1] ?? null;
  const index = chosen ? shown.findIndex((p) => p.id === chosen.id) : 0;
  const gain = gainSinceFirstPB(points);
  const rows = useMemo(() => inPeriod(points, period, asOf).reverse(), [points, period, asOf]);
  /** The last result of all: their level now, when it isn't their PB. */
  const latest = points[points.length - 1] ?? null;
  const move = (by: number) => {
    const target = shown[index + by];
    if (target) setPickedId(target.id);
  };

  return (
    <article className="pb-page" aria-label={test ? `PB history · ${shortTitle(test)}` : "PB history"}>
      <div className="pb-head">
        <Link className="cal-head-button" to={links.rower(rowerId)}>Back to rower</Link>
        <h2 className="pb-title">{test ? `PB history · ${shortTitle(test)}` : "PB history"}</h2>
      </div>
      {loaded?.name && <p className="rc-meta pb-name">{loaded.name}</p>}
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{`Couldn’t load this history. ${error}`}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!loaded && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {loaded && !current && <p className="rp-card rc-empty pb-message">{`No ${loaded.test.label} results yet.`}</p>}
      {loaded && current && (
        <>
          <div className="rp-card pb-current">
            <div>
              <div className="pb-overline">Current personal best</div>
              <div className="pb-value num">{valueText(current.value, duration)}</div>
              <div className="rc-meta num">{fullDay(current.date)}</div>
            </div>
            {gain !== null && gain > 0 && (
              <span className="rp-pb pb-gain num">
                {duration ? `${metresText(gain)} further` : `${durationMsText(Math.trunc(gain))} faster`}
              </span>
            )}
          </div>
          <div className="pb-periods" role="radiogroup" aria-label="Period">
            {PERIODS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={period === p.id} className="pe-segment" onClick={() => setPeriod(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="rp-card rc-empty pb-message">No personal bests in this period.</p>
          ) : (
            <div className="rp-card pb-chart-card">
              <div className="pb-chart-head">
                <h3 className="pb-card-title">PB progression</h3>
                <span className="rc-meta">{duration ? "Higher is further" : "Lower is faster"}</span>
              </div>
              <p className="rc-meta">{duration ? "Distance · metres" : "Time · min:sec"}</p>
              <PBChart points={shown} selectedId={chosen?.id ?? null} isDurationBased={duration} onSelect={setPickedId} />
              {chosen && (
                <div className="rc-effort-panel">
                  <div>
                    <div className="rc-effort-week num">{fullDay(chosen.date)}</div>
                    <div className="rc-meta">{chosen.id === current.id ? "Latest personal best" : "Personal best"}</div>
                  </div>
                  <div className="pb-selected-value num">{valueText(chosen.value, duration)}</div>
                </div>
              )}
              <div className="pb-scrubber">
                <button type="button" className="cal-icon-button" aria-label="Previous" title="Previous" disabled={index <= 0} onClick={() => move(-1)}>{"‹"}</button>
                <input type="range" className="pb-slider" aria-label="Result" min={0} max={Math.max(shown.length - 1, 0)} step={1} value={index}
                  aria-valuetext={chosen ? `${fullDay(chosen.date)}, ${valueText(chosen.value, duration)}` : undefined}
                  onChange={(e) => setPickedId(shown[Number(e.target.value)]?.id ?? null)} />
                <button type="button" className="cal-icon-button" aria-label="Next" title="Next" disabled={index >= shown.length - 1} onClick={() => move(1)}>{"›"}</button>
              </div>
              <p className="rc-meta rc-centre">Click the chart or slide to explore each result.</p>
            </div>
          )}
          {rows.length > 0 && (
            <>
              <h3 className="rc-section">Every result</h3>
              <ul className="rp-card rp-tests pb-list">
                {rows.map((p) => {
                  const isCurrent = p.id === current.id;
                  const said = isCurrent ? "Current PB" : p.isPB ? "Personal best" : p.id === latest?.id ? "Current level" : null;
                  const text = (
                    <>
                      <span>
                        <span className="rp-test-label num">{fullDay(p.date)}</span>
                        <span className="rc-meta">{[said, p.entered ? "Entered" : null].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="rp-test-value num">{valueText(p.value, duration)}</span>
                    </>
                  );
                  return (
                    <li key={p.id}>
                      {/* Only a PB is on the chart, so only a PB can be chosen. */}
                      {p.isPB
                        ? <button type="button" className={isCurrent ? "pb-row pb-row-current" : "pb-row"} onClick={() => setPickedId(p.id)}>{text}</button>
                        : <div className="pb-row pb-row-slower">{text}</div>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </article>
  );
}
