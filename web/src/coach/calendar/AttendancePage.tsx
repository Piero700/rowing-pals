import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { addDays, dayText, parseDay, percentText, term, termText, totalsOf, type Totals } from "../rules/calendarRules";
import type { AttendanceMark, ClubMember, ClubTerm } from "../rules/calendarTypes";
import { useWide } from "../shell/useWide";
import { loadClubPractices, loadMarksFor, loadMembers, loadSquads, loadTerms } from "./calendarService";
import type { Squad } from "./calendarTypes";
import { links } from "./calendarLinks";
import { startOfDay } from "../rules/dates";

type Span = "term" | "fourWeeks" | "custom";
const SPANS: { id: Span; label: string }[] = [
  { id: "term", label: "This term" },
  { id: "fourWeeks", label: "4 weeks" },
  { id: "custom", label: "Custom" },
];

interface Line {
  id: string;
  name: string;
  detail: string;
  totals: Totals;
}

type Base = { terms: ClubTerm[]; members: ClubMember[]; squads: Squad[] };
type Marked = { key: string; squadLines: Line[]; rowerLines: Line[] };

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The days counted, first and last, as AttendanceTotalsViewModel.range: null for This term with no term holding today. */
function rangeOf(span: Span, today: Date, currentTerm: ClubTerm | null, customFrom: string, customTo: string): { from: Date; to: Date } | null {
  if (span === "term") {
    const from = currentTerm ? parseDay(currentTerm.startsOn) : null;
    return from ? { from, to: today } : null;
  }
  if (span === "fourWeeks") return { from: addDays(today, -27), to: today };
  const a = parseDay(customFrom);
  const b = parseDay(customTo);
  if (!a || !b) return null;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

/** Lines for the squads (highest first) and the rowers with something counted (lowest first). */
function buildLines(marks: AttendanceMark[], base: Base): { squadLines: Line[]; rowerLines: Line[] } {
  const squadLines = base.squads
    .map((squad): Line => {
      const totals = totalsOf(marks, new Set(squad.memberIds));
      return { id: squad.id, name: squad.name, detail: `${totals.attended} of ${totals.counted} sessions`, totals };
    })
    .sort((a, b) => (b.totals.counted === 0 ? -1 : b.totals.attended / b.totals.counted) - (a.totals.counted === 0 ? -1 : a.totals.attended / a.totals.counted));
  const rowerLines = base.members
    .flatMap((member): Line[] => {
      const totals = totalsOf(marks, new Set([member.id]));
      if (totals.counted === 0) return [];
      const squad = base.squads.find((s) => s.memberIds.includes(member.id))?.name;
      const detail = [squad, `${totals.attended} of ${totals.counted}`].filter((x): x is string => !!x).join(" · ");
      return [{ id: member.id, name: member.displayName, detail, totals }];
    })
    .sort((a, b) => a.totals.attended / a.totals.counted - b.totals.attended / b.totals.counted);
  return { squadLines, rowerLines };
}

function LineCard({ lines, opensRower }: { lines: Line[]; opensRower: boolean }) {
  return (
    <GroupedCard>
      <ul className="att-lines">
        {lines.map((line) => {
          const inner = (
            <>
              <span className="att-text">
                <span className="att-name">{line.name}</span>
                <span className="att-detail num">{line.detail}</span>
              </span>
              <span className="att-percent num">{percentText(line.totals) ?? "–"}</span>
            </>
          );
          return (
            <li key={line.id} className="att-line">
              {opensRower ? <Link className="att-row" to={links.rower(line.id)}>{inner}</Link> : <div className="att-row">{inner}</div>}
            </li>
          );
        })}
      </ul>
    </GroupedCard>
  );
}

/** Attendance totals (AttendanceTotalsView; decision 39): the current term with Edit dates, This term · 4 weeks · Custom,
 * then By squad and By rower, lowest first, side by side on a wide window. */
export function AttendancePage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const wide = useWide();
  // This week's links come with ?span=weeks and the squad picked there.
  const [params] = useSearchParams();
  const [span, setSpan] = useState<Span>(params.get("span") === "weeks" ? "fourWeeks" : "term");
  const [squad, setSquad] = useState<string | null>(params.get("squad"));
  const today = useMemo(() => startOfDay(now ?? new Date()), [now]);
  const [customFrom, setCustomFrom] = useState(() => dayText(addDays(today, -27)));
  const [customTo, setCustomTo] = useState(() => dayText(today));
  const [base, setBase] = useState<Base | null>(null);
  const [marked, setMarked] = useState<Marked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  // The terms, members and squads load once; only the answer to the latest request applies.
  useEffect(() => {
    let current = true;
    setBase(null);
    setMarked(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [terms, members, squads] = await Promise.all([loadTerms(supabase, clubId), loadMembers(supabase, clubId), loadSquads(supabase, clubId)]);
        if (current) setBase({ terms, members, squads });
      } catch (e) {
        if (current) setError(`Couldn’t load attendance. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  const currentTerm = base ? term(dayText(today), base.terms) : null;
  const range = rangeOf(span, today, currentTerm, customFrom, customTo);
  const rangeKey = range ? `${dayText(range.from)}..${dayText(range.to)}` : "none";

  // The marks for the days on show: a slower answer for days since changed is dropped.
  useEffect(() => {
    if (!base) return;
    if (!range) {
      setMarked({ key: rangeKey, squadLines: [], rowerLines: [] });
      return;
    }
    let current = true;
    setMarked(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const instant = (now ?? new Date()).getTime();
        const practices = (await loadClubPractices(supabase, clubId, range.from, addDays(range.to, 1)))
          .filter((p) => !p.cancelled && p.startsAt.getTime() <= instant);
        const marks = await loadMarksFor(supabase, practices.map((p) => p.id));
        if (current) setMarked({ key: rangeKey, ...buildLines(marks, base) });
      } catch (e) {
        if (current) setError(`Couldn’t load attendance. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // `range` is read through `rangeKey`, which carries its days.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, clubId, base, rangeKey, now]);

  const picked = base?.squads.find((s) => s.id === squad) ?? null;
  const squadLines = marked?.squadLines.filter((l) => picked === null || l.id === picked.id) ?? [];
  const rowerLines = marked?.rowerLines.filter((l) => picked === null || picked.memberIds.includes(l.id)) ?? [];
  const loaded = base !== null && marked !== null && marked.key === rangeKey;
  return (
    <section className="coach-page att-page">
      <div className="pe-head">
        <Link className="pe-back" to="/rowers">‹ Rowers</Link>
        <h1>Attendance</h1>
      </div>
      <GroupedCard>
        <div className="att-term">
          <div className="att-text">
            <span className="att-detail">Current term</span>
            <span className="att-name num">{base ? (currentTerm ? termText(currentTerm) : "No term set for today") : "…"}</span>
          </div>
          <Link className="cal-pill-button" to="/club#season">Edit dates</Link>
        </div>
      </GroupedCard>
      <div className="pe-segments" role="radiogroup" aria-label="Period">
        {SPANS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={span === s.id} className="pe-segment" onClick={() => setSpan(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {base && base.squads.length > 0 && (
        <label className="cmp-field">
          <span className="cmp-field-label">Squad</span>
          <select className="cmp-select" value={picked?.id ?? ""} onChange={(e) => setSquad(e.target.value === "" ? null : e.target.value)}>
            <option value="">All squads</option>
            {base.squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      {span === "custom" && (
        <GroupedCard>
          <div className="grouped-row">
            <span className="grouped-row-label">From</span>
            <span className="grouped-row-value">
              <input className="grouped-input num" type="date" aria-label="From" value={customFrom} onChange={(e) => e.target.value && setCustomFrom(e.target.value)} />
            </span>
          </div>
          <div className="grouped-row">
            <span className="grouped-row-label">To</span>
            <span className="grouped-row-value">
              <input className="grouped-input num" type="date" aria-label="To" value={customTo} onChange={(e) => e.target.value && setCustomTo(e.target.value)} />
            </span>
          </div>
        </GroupedCard>
      )}
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          {!base && <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>}
        </div>
      )}
      {!loaded && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {loaded && !range && <p className="cal-note">Set this term’s dates with Edit dates, or choose 4 weeks or Custom.</p>}
      {loaded && range && marked && (
        <>
          <div className={wide ? "att-columns att-columns-wide" : "att-columns"}>
            <div className="att-column">
              <h2 className="pe-heading">By squad</h2>
              {squadLines.length === 0 ? <p className="cal-note">No squads yet.</p> : <LineCard lines={squadLines} opensRower={false} />}
            </div>
            <div className="att-column">
              <div className="att-column-head">
                <h2 className="pe-heading">By rower</h2>
                <span className="att-detail">Lowest first</span>
              </div>
              {rowerLines.length === 0 ? <p className="cal-note">No registers taken in these dates yet.</p> : <LineCard lines={rowerLines} opensRower />}
            </div>
          </div>
          <p className="cal-note">Present and Late count as attended. Excused sessions are left out of the total.</p>
        </>
      )}
    </section>
  );
}
