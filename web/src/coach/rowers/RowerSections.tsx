// The parts of a rower's page (CoachRowerView), each one a card or a titled block, in the iPhone's words and order.

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { RegisterMark } from "../rules/calendarTypes";
import { totals } from "../rules/calendarRules";
import * as Rules from "../rules/coachingRules";
import type { CoachFlag, CoachRower } from "../rules/coachingRules";
import { MARK_LABEL } from "../calendar/registerModel";
import { EffortTrendChart } from "./charts/EffortTrendChart";
import { TargetBar } from "./charts/TargetBar";
import { FlagChip } from "./FlagChip";
import { RowerAvatar } from "./RowerAvatar";
import type { RowerDetail } from "./rowerDetail";
import type { PostTile } from "./rowersService";
import { testDetail, testValue, type TestLine } from "./testLines";

export function Section({ title, trailing, children }: { title: string; trailing?: string; children: ReactNode }) {
  return (
    <section className="rp-section">
      <div className="rp-section-head">
        <h3 className="rc-section">{title}</h3>
        {trailing && <span className="rc-meta num">{trailing}</span>}
      </div>
      {children}
    </section>
  );
}

/** Who they are: their level and squads, then Age and bodyweight only when the database returned them (a junior's
 *  weight is withheld, decision 107, so there is no chip for it), and Private account. */
export function Identity({ rower, age, weightKg }: { rower: CoachRower; age: number | null; weightKg: number | null }) {
  const weight = Rules.weightChipText(weightKg);
  return (
    <div className="rp-identity">
      <RowerAvatar name={rower.displayName} large />
      <h2 className="rp-name">{rower.displayName}</h2>
      <p className="rc-meta">{Rules.rowerSubtitle(rower)}</p>
      <div className="rp-chips">
        {age !== null && <FlagChip text={`Age ${age}`} />}
        {weight !== null && <FlagChip text={weight} />}
        {rower.isPrivate && <FlagChip text="Private account" />}
      </div>
      <Link className="cal-head-button" to={links.compareWith(rower.id)}>Compare this rower</Link>
    </div>
  );
}

export function FlagCard({ flag }: { flag: CoachFlag }) {
  const warning = Rules.flagIsWarning(flag);
  return (
    <div className={warning ? "rp-flag rp-flag-warning" : "rp-flag"} role="group" aria-label={Rules.flagTitle(flag)}>
      <svg className="rp-flag-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {warning
          ? <path d="M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.01" />
          : <path d="M3 12V4h8l10 10-8 8L3 12Zm5-4v.01" />}
      </svg>
      <div>
        <div className="rp-flag-title">{Rules.flagTitle(flag)}</div>
        <div className="rc-meta num">{Rules.flagDetailText(flag)}</div>
      </div>
    </div>
  );
}

/** This week: km against the target (red while behind), sessions and the predicted time, with the target bar. */
export function WeekStats({ rower }: { rower: CoachRower }) {
  const behind = Rules.isBehindTarget(rower);
  const range = Rules.predictionRange(rower.prediction);
  return (
    <div className="rp-card rp-week">
      <div className="rp-stats">
        <Stat value={Rules.km(rower.weekMetres)} label={`of ${Rules.km(rower.weeklyTargetM, false)} km`} alert={behind} />
        <Stat value={String(rower.weekSessions)} label={rower.weekSessions === 1 ? "session" : "sessions"} />
        <Stat value={Rules.predictedTime(rower.prediction) ?? "—"} label={range ? `pred. ${range}` : "pred."} />
      </div>
      <TargetBar metres={rower.weekMetres} target={rower.weeklyTargetM} behind={behind} />
    </div>
  );
}

function Stat({ value, label, alert = false }: { value: string; label: string; alert?: boolean }) {
  return (
    <div className="rp-stat">
      <div className={alert ? "rp-stat-value rp-alert num" : "rp-stat-value num"}>{value}</div>
      <div className="rc-meta">{label}</div>
    </div>
  );
}

export function EffortCard({ rower, detail }: { rower: CoachRower; detail: RowerDetail }) {
  const elevated = rower.flags.some((f) => f.type === "elevatedEffort");
  return (
    <div className="rp-card">
      <div className="rp-effort-head">
        <span className="rc-meta">Average effort per session</span>
        <span className={elevated ? "rp-effort-now rp-alert num" : "rp-effort-now num"}>
          {detail.recentEffort === null ? "No ratings this week" : `${detail.recentEffort.toFixed(1)} / 10`}
        </span>
      </div>
      {detail.weeklyEffort.some((w) => w !== null)
        ? <EffortTrendChart weeks={detail.weeklyEffort} weekStarts={detail.weekStarts} average={detail.monthEffort} isElevated={elevated} />
        : <p className="rc-empty">No effort ratings in the last 8 weeks.</p>}
    </div>
  );
}

/** Their latest result at each test with its power and W/kg (W/kg only here, decision 35). */
export function TestsCard({ lines, weightKg, rowerId }: { lines: readonly TestLine[]; weightKg: number | null; rowerId: string }) {
  if (lines.length === 0) return <p className="rp-card rc-empty">No test results yet.</p>;
  return (
    <ul className="rp-card rp-tests">
      {lines.map((line) => (
        <li key={line.key}>
          <Link className="rp-test" to={links.pbHistory(rowerId, line.key)} aria-label={`${line.label}, PB history`}>
            <div>
              <div className="rp-test-label num">{line.label}</div>
              <div className="rc-meta num">{testDetail(line, weightKg)}</div>
            </div>
            {line.isBest && <span className="rp-pb">PB</span>}
            <span className="rp-test-value num">{testValue(line)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const MARK_ORDER: RegisterMark[] = ["present", "late", "absent", "excused"];

/** Each practice's mark this term, oldest first: Present, Late, Absent or Excused (decision 39). */
export function AttendanceStrip({ marks }: { marks: readonly RegisterMark[] }) {
  return (
    <div className="rp-card">
      <ul className="rp-marks">
        {marks.map((mark, i) => (
          <li key={i} className={`rp-mark rp-mark-${mark}`} role="img" aria-label={MARK_LABEL[mark]}>{MARK_LABEL[mark].charAt(0)}</li>
        ))}
      </ul>
      <p className="rp-marks-legend rc-meta" aria-hidden="true">
        {MARK_ORDER.map((m) => <span key={m}>{`${MARK_LABEL[m].charAt(0)} ${MARK_LABEL[m]}`}</span>)}
      </p>
    </div>
  );
}

export const marksTrailing = (marks: readonly RegisterMark[]): string => {
  const t = totals([...marks]);
  return `${t.attended} of ${t.counted}`;
};

/** The latest posts' monitor photos in a grid. Private posts never come back from the database (decision 106), and
 *  a post with no photo shows an empty tile. */
export function PostsGrid({ posts, rowerId }: { posts: readonly PostTile[]; rowerId: string }) {
  if (posts.length === 0) return <p className="rp-card rc-empty">No posts yet.</p>;
  return (
    <ul className="rp-posts">
      {posts.map((post) => (
        <li key={post.sessionId} className="rp-post">
          <Link className="rp-post-link" to={links.post(rowerId, post.sessionId)} aria-label="Open post" title="Open post">
            {post.photoUrl
              ? <img src={post.photoUrl} alt="Monitor photo from a post" loading="lazy" />
              : <span className="rp-post-empty" role="img" aria-label="Post without a photo" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
