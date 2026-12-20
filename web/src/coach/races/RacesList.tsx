import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { loadSquads } from "../calendar/calendarService";
import type { Squad } from "../calendar/calendarTypes";
import { eventDays, parseDay } from "../rules/calendarRules";
import { Breadcrumb } from "../shared/Breadcrumb";
import { FilterChip } from "../shared/CoachFilterBar";
import { LoadError } from "../shared/LoadError";
import { useToday } from "../shared/useToday";
import { raceForSquad, raceLink, raceRow, seasonText, splitRaces, type RaceData, type RaceRow } from "./raceModel";
import { loadRaceData } from "./raceService";

type Which = "coming" | "past";

/** One cell in its tone. */
const Cell = ({ v, num = false }: { v: { text: string; tone: string }; num?: boolean }) => <td className={`rc-${v.tone}${num ? " rc-num" : ""}`}>{v.text}</td>;

function RaceTable({ rows, label, full }: { rows: RaceRow[]; label: string; full: boolean }) {
  return (
    <div className="rc-scroll">
      <table className="rc-table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Race</th>
            <th scope="col">Date</th>
            <th scope="col">Place</th>
            <th scope="col" className="rc-num">Crews</th>
            <th scope="col">Entered</th>
            {full && <th scope="col">Entries close</th>}
            {full && <th scope="col">British Rowing no.</th>}
            {full && <th scope="col">Entry fees</th>}
            {full && <th scope="col">Travel</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.race.id}>
              <th scope="row"><Link className="rc-name" to={raceLink(r.race.id)}>{r.race.name}</Link></th>
              <td className="rc-sec">{eventDays(r.race)}</td>
              <td className="rc-sec">{r.race.place ?? "–"}</td>
              <td className={`rc-num${r.crews === 0 ? " rc-faint" : ""}`}>{r.crews}</td>
              <Cell v={r.crews === 0 || full ? r.enteredText : { ...r.enteredText, tone: r.entered === r.crews ? "ok" : "faint" }} />
              {full && <Cell v={r.closes} />}
              {full && <Cell v={r.br} />}
              {full && <Cell v={r.fees} />}
              {full && <Cell v={r.travel} />}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Races (decision 137): every race of the season in one list, Coming up or Past, with what still needs doing before
 * each in colour: crews entered, the closing date, British Rowing numbers, entry fees and travel. */
export function RacesList({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const todayText = useToday(now);
  const today = useMemo(() => parseDay(todayText) ?? new Date(), [todayText]);
  const [data, setData] = useState<(RaceData & { columns: boolean }) | null>(null);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [which, setWhich] = useState<Which>("coming");
  const [squad, setSquad] = useState("all");

  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const [loaded, all] = await Promise.all([loadRaceData(db, clubId), loadSquads(db, clubId).catch(() => [] as Squad[])]);
        if (!current) return;
        setData(loaded);
        setSquads(all);
      } catch (e) {
        if (current) setError(e instanceof Error ? e.message : "");
      }
    })();
    return () => {
      current = false;
    };
  }, [clubId, client, tries]);

  const split = data ? splitRaces(data.races.filter((r) => raceForSquad(r, squad)), today) : null;
  const shown = split ? (which === "coming" ? split.coming : split.past) : [];
  // Before the migration the list keeps the columns it can fill.
  const full = !!data && data.columns && data.entries !== null;

  return (
    <section className="coach-page wk-page rc-page">
      <div className="bt-head-row">
        <h1>Races</h1>
        <Breadcrumb context={seasonText(today)} />
        <Link className="cal-pill-button d-primary" to={links.newEvent(today, "race")}>Add race</Link>
      </div>
      <div className="cf-bar">
        <nav className="cmp-period" aria-label="Which races">
          <button type="button" className="cmp-seg num" aria-pressed={which === "coming"} onClick={() => setWhich("coming")}>Coming up {split ? split.coming.length : ""}</button>
          <button type="button" className="cmp-seg num" aria-pressed={which === "past"} onClick={() => setWhich("past")}>Past {split ? split.past.length : ""}</button>
        </nav>
        {squads.length > 0 && <FilterChip label="Squad" value={squad} options={[{ id: "all", name: "All" }, ...squads.map((s) => ({ id: s.id, name: s.name }))]} onPick={setSquad} />}
      </div>
      {error !== null && <LoadError what="the races" detail={error} onRetry={() => setTries((n) => n + 1)} />}
      {!data && error === null && <p className="form-notice" aria-busy="true">Loading…</p>}
      {data && shown.length === 0 && (
        <p className="form-notice">
          {which === "coming" ? "No races coming up. Press Add race to put one in the calendar: rowers say if they can race on their phone." : "No past races yet."}
        </p>
      )}
      {data && shown.length > 0 && (
        <>
          <RaceTable rows={shown.map((r) => raceRow(r, data, today))} label={which === "coming" ? "Coming up" : "Past"} full={full} />
          {full && which === "coming" && (
            <p className="rc-hint rc-actions">Only what still needs doing is in colour; everything sorted is a green tick. The same things come up in Needs doing on This week as each date gets close.</p>
          )}
        </>
      )}
    </section>
  );
}
