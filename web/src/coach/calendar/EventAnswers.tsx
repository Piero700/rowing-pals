import { useState } from "react";
import { Link } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { remindEventLink } from "../needs/remind";
import { eventCounts, eventDays } from "../rules/calendarRules";
import { ROWING_SIDE_LABELS, type ClubMember, type EventResponse } from "../rules/calendarTypes";
import { firstName } from "../rules/names";
import { links } from "./calendarLinks";
import type { CalendarEvent } from "./calendarTypes";

/** How many of an answer list show before "and N more" (AnswerListCard.shownAtFirst). */
const SHOWN_AT_FIRST = 8;

interface Person {
  member: ClubMember;
  /** The side they row on, and what they wrote, in quotes; null for neither. */
  detail: string | null;
}

/** One answer's card (AnswerListCard): the title with how many, "Nobody." when empty, a row per person that opens the
 * rower, and "and N more" past eight. */
function AnswerList({ title, people }: { title: string; people: Person[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, SHOWN_AT_FIRST);
  const hidden = people.length - shown.length;
  return (
    <section>
      <h3 className="ev-list-head"><span>{title}</span><span className="num">{people.length}</span></h3>
      {people.length === 0 ? (
        <p className="form-notice">Nobody.</p>
      ) : (
        <GroupedCard>
          {shown.map((p) => (
            <Link key={p.member.id} className="ev-person" to={links.rower(p.member.id)}>
              <span>{p.member.displayName}</span>
              {p.detail && <span className="ev-person-detail">{p.detail}</span>}
            </Link>
          ))}
          {hidden > 0 && <button type="button" className="ev-more num" onClick={() => setAll(true)}>and {hidden} more</button>}
        </GroupedCard>
      )}
    </section>
  );
}

/** The three counts of a race or event: can race, can't, no answer. */
export function EventStats({ event, audience, responses }: { event: CalendarEvent; audience: ReadonlySet<string>; responses: readonly EventResponse[] }) {
  const counts = eventCounts(new Set(audience), [...responses]);
  return (
    <div className="ev-stats">
      <span className="ev-stat"><span className="ev-stat-value num">{counts.available}</span><span className="ev-stat-label">{event.kind === "race" ? "can race" : "can come"}</span></span>
      <span className="ev-stat"><span className="ev-stat-value num">{counts.cant}</span><span className="ev-stat-label">can’t</span></span>
      <span className="ev-stat"><span className="ev-stat-value num">{counts.noAnswer}</span><span className="ev-stat-label">no answer</span></span>
    </div>
  );
}

/** Who can race, who can't and who hasn't said, with a reminder written for this race: the same on the race's own page
 * and in the Calendar's panel (decision 129). */
export function EventAnswers(
  { event, audience, responses, members }: { event: CalendarEvent; audience: ReadonlySet<string>; responses: readonly EventResponse[]; members: readonly ClubMember[] },
) {
  const isRace = event.kind === "race";
  if (!event.asksAvailability) {
    return (
      <p className="form-notice">
        Rowers aren’t asked who can come to this one. Turn on “Ask who can {isRace ? "race" : "come"}” in Edit to ask them.
      </p>
    );
  }
  const byUser = new Map<string, EventResponse>();
  for (const r of responses) if (!byUser.has(r.userId)) byUser.set(r.userId, r);
  const yes: Person[] = [];
  const no: Person[] = [];
  const none: Person[] = [];
  for (const member of members) {
    if (!audience.has(member.id)) continue;
    const r = byUser.get(member.id);
    if (r === undefined) none.push({ member, detail: null });
    else if (r.canCome) yes.push({ member, detail: [member.side ? ROWING_SIDE_LABELS[member.side] : null, r.reason ? `“${r.reason}”` : null].filter(Boolean).join(" · ") || null });
    else no.push({ member, detail: r.reason ? `“${r.reason}”` : null });
  }
  return (
    <>
      <AnswerList title={isRace ? "Can race" : "Can come"} people={yes} />
      <AnswerList title={isRace ? "Can’t race" : "Can’t come"} people={no} />
      <AnswerList title="No answer yet" people={none} />
      {none.length > 0 && (
        <a className="cal-text-button" target="_blank" rel="noopener noreferrer"
          href={remindEventLink(none.map((p) => firstName(p.member.displayName)), { name: event.name, isRace, day: eventDays(event) })}>
          <span className="num">{`Remind the ${none.length}`}</span>
        </a>
      )}
    </>
  );
}
