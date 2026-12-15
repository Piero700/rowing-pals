import { Link } from "react-router-dom";
import { dayLabel, eventCounts, eventDays, time, type Counts } from "../rules/calendarRules";
import type { ListGroup } from "../rules/availabilityRules";
import type { Practice } from "../rules/calendarTypes";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import type { AvailabilityWeekData } from "./calendarTypes";
import { GroupHeader, glanceLabel } from "./GroupCard";

const displayTitle = (p: Practice) => p.title ?? "Session";

/** "At a glance": every session with a bar of who can and can't come; press one to pick it. */
export function Glance({ practices, everyone, countsOf, audienceSize, selectedId, onPick }: {
  practices: Practice[];
  everyone: number;
  countsOf: (p: Practice) => Counts;
  audienceSize: (p: Practice) => number;
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <section className="av-section">
      <div className="av-section-head">
        <h2 className="cal-section-title">At a glance</h2>
        <span className="av-faint num">of {everyone} rowers</span>
      </div>
      <div className="av-card av-glance">
        {practices.map((p) => {
          const counts = countsOf(p);
          const total = Math.max(audienceSize(p), 1);
          return (
            <button key={p.id} type="button" className="av-glance-row" aria-pressed={p.id === selectedId}
              aria-label={`${glanceLabel(p)}, ${displayTitle(p)}: ${counts.available} available, ${counts.cant} can’t`} onClick={() => onPick(p.id)}>
              <span className="av-glance-label">
                <span className="num av-glance-when">{glanceLabel(p)}</span>
                <span className="av-faint av-glance-title">{displayTitle(p)}</span>
              </span>
              <span className="av-bar" aria-hidden="true">
                <span className="av-bar-available" style={{ width: `${(100 * counts.available) / total}%` }} />
                <span className="av-bar-cant" style={{ width: `${(100 * counts.cant) / total}%` }} />
              </span>
              <span className="av-glance-count num" aria-hidden="true"><strong>{counts.available}</strong> ✓ · {counts.cant} ✗</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The picked session: when and where, then only the rowers who can come, by group, with their side or a COX pill. */
export function SessionSection({ practice, groups, closed, onToggle }: {
  practice: Practice;
  groups: ListGroup[];
  closed: Set<string>;
  onToggle: (group: string) => void;
}) {
  const people = groups.reduce((n, g) => n + g.people.length, 0);
  return (
    <section className="av-section">
      <h2 className="av-session-title num">{dayLabel(practice.startsAt)} · {time(practice.startsAt)} {displayTitle(practice).toLowerCase()}</h2>
      {practice.place && <p className="av-faint">{practice.place}</p>}
      <div className="av-section-head">
        <h2 className="cal-section-title">Available</h2>
        <span className="av-faint num">{people}</span>
      </div>
      {groups.length === 0 && <p className="cal-note">Nobody yet.</p>}
      {groups.map((g) => {
        const isOpen = !closed.has(g.group);
        return (
          <div key={g.group} className="av-list-group">
            <GroupHeader group={g.group} trailing={`${g.people.length} of ${g.size}`} isOpen={isOpen} onToggle={() => onToggle(g.group)} />
            {isOpen && (
              <ul className="av-card av-people">
                {g.people.map((person) => (
                  <li key={person.member.id}>
                    <Link className="av-person" to={links.rower(person.member.id)}>
                      <span className="av-avatar" aria-hidden="true">{person.member.displayName.charAt(0)}</span>
                      <span className="av-person-name">
                        {person.member.displayName}
                        {person.note && <span className="av-person-note">“{person.note}”</span>}
                      </span>
                      {person.member.side === "cox" ? <span className="av-cox">COX</span>
                        : person.detail && <span className="av-faint">{person.detail}</span>}
                      <span className="av-person-tick" role="img" aria-label="available">✓</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <Link className="cal-head-button av-plan" to={links.planBoats(practice.id)}>
        <CalIcon name="boat" />
        Plan boats for this session
      </Link>
      <p className="cal-note">Only available rowers are offered when you crew the boats. The boats are saved into this session, so nothing new is added to the calendar.</p>
    </section>
  );
}

/** The races (and events that ask) coming up, with how many can race. */
export function Races({ week }: { week: AvailabilityWeekData }) {
  if (week.events.length === 0) return null;
  return (
    <section className="av-section">
      <h2 className="cal-section-title">Races</h2>
      <div className="cal-cards">
        {week.events.map((e) => {
          const counts = eventCounts(week.eventAudiences[e.id] ?? new Set(), week.eventResponses[e.id] ?? []);
          return (
            <Link key={e.id} className="cal-card cal-card-link" to={links.event(e.id)}>
              <span className="cal-card-text">
                <span className="cal-card-title">{e.name}</span>
                <span className="cal-card-sub num">{[eventDays(e), e.place].filter(Boolean).join(" · ")}</span>
                <span className="cal-card-sub num">{counts.available} can {e.kind === "race" ? "race" : "come"} · {counts.cant} can’t · {counts.noAnswer} no answer</span>
              </span>
              <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
