import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { WorkoutAttendance } from "../rules/calendarTypes";
import * as Rules from "../rules/coachingRules";
import type { CoachRower } from "../rules/coachingRules";
import { TargetBar } from "./charts/TargetBar";
import { FlagChip } from "./FlagChip";
import { RowerAvatar } from "./RowerAvatar";

/** One rower on the Rowers list (RowerCard): who they are and their squads, this week's km against their target with a
 *  bar (red while behind the pro-rata target, decision 43), sessions, their 2k PB, the Pace Engine's 2k prediction,
 *  and any flags. Attendance, top right, is the share of set workouts posted for and practices attended over the last
 *  8 weeks (decision 62). It opens that rower's page. */
export function RowerRow({ rower, attendance, selected }: { rower: CoachRower; attendance?: WorkoutAttendance; selected: boolean }) {
  const attendanceText = attendance ? Rules.attendanceText(attendance) : null;
  return (
    <Link to={links.rower(rower.id)} className={selected ? "rr-card rr-card-selected" : "rr-card"} aria-current={selected ? "true" : undefined}>
      <div className="rr-identity">
        <RowerAvatar name={rower.displayName} />
        <div className="rr-who">
          <div className="rr-name">{rower.displayName}</div>
          <div className="rc-meta">{Rules.rowerSubtitle(rower)}</div>
        </div>
        {attendanceText && <div className="rc-meta num">{attendanceText}</div>}
      </div>
      <div className="rr-line">
        <span className="rc-meta num">
          <span className="rr-strong">{Rules.km(rower.weekMetres)}</span>
          {` / ${Rules.km(rower.weeklyTargetM, false)} km this week`}
        </span>
        <span className="rc-meta num">{Rules.sessionsText(rower.weekSessions)}</span>
      </div>
      <TargetBar metres={rower.weekMetres} target={rower.weeklyTargetM} behind={Rules.isBehindTarget(rower)} />
      <div className="rr-line">
        <span className="rc-meta num">
          {"2k PB "}
          <span className="rr-strong">{rower.twoKBestMs === null ? "—" : Rules.durationMsText(rower.twoKBestMs)}</span>
        </span>
        <span className="rc-meta num">
          {"Predicted "}
          <span className="rr-strong rr-predicted">{Rules.predictionText(rower.prediction)}</span>
        </span>
      </div>
      {rower.flags.length > 0 && (
        <div className="rr-flags">
          {rower.flags.map((flag) => <FlagChip key={flag.type} text={Rules.flagChipText(flag)} warning={Rules.flagIsWarning(flag)} />)}
        </div>
      )}
    </Link>
  );
}
