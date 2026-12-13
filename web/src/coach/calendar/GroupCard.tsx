import { dayLabel, time } from "../rules/calendarRules";
import type { Cell, WeekGroup } from "../rules/availabilityRules";
import type { Practice } from "../rules/calendarTypes";
import { GROUP_NAMES, type RowerGroup } from "../rules/rowerGroup";
import { CalIcon } from "./CalIcons";

/** "Mon" over "AM" (AvailabilityViewModel.columnLabel). */
export function columnLabel(practice: Practice): { day: string; part: string } {
  return { day: dayLabel(practice.startsAt).split(" ")[0], part: practice.startsAt.getHours() < 12 ? "AM" : "PM" };
}

/** "Mon 06:30" (AvailabilityViewModel.glanceLabel). */
export const glanceLabel = (practice: Practice): string => `${dayLabel(practice.startsAt).split(" ")[0]} ${time(practice.startsAt)}`;

const MARKS: Record<Cell, { mark: string; spoken: string }> = {
  available: { mark: "✓", spoken: "available" },
  cant: { mark: "✗", spoken: "can’t" },
  noAnswer: { mark: "–", spoken: "no answer" },
  notInvited: { mark: "", spoken: "not invited" },
};

/** "Tom A." from "Tom Ashworth". */
export function shortName(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  const last = parts[parts.length - 1];
  return parts.length > 1 && last ? `${parts[0]} ${last[0]}.` : name;
}

/** A group's heading on Who's available: its colour, name, a count and a chevron; it opens and closes the group. */
export function GroupHeader({ group, trailing, isOpen, onToggle }: { group: RowerGroup; trailing: string; isOpen: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="av-group-head" aria-expanded={isOpen} aria-label={`${GROUP_NAMES[group]}, ${trailing}`} onClick={onToggle}>
      {group !== "notSet" && <span className={`av-dot av-dot-${group}`} aria-hidden="true" />}
      <span className={group === "notSet" ? "av-group-name av-group-name-faint" : "av-group-name"}>{GROUP_NAMES[group]}</span>
      <span className="av-group-count num" aria-hidden="true">{trailing}</span>
      <CalIcon name="chevronRight" className={isOpen ? "cal-icon cal-icon-faint av-chevron av-chevron-open" : "cal-icon cal-icon-faint av-chevron"} />
    </button>
  );
}

/** One group's week (decision 123): the practices across the top (press one to pick it), a row of ticks per rower
 * while the group is open, and how many can come at the foot. Every practice of the week shares the width, so the
 * grid never scrolls sideways. */
export function GroupCard({ group, practices, selectedId, isOpen, onToggle, onPick }: {
  group: WeekGroup;
  practices: Practice[];
  selectedId: string | null;
  isOpen: boolean;
  onToggle: () => void;
  onPick: (id: string) => void;
}) {
  const name = GROUP_NAMES[group.group];
  const tint = (p: Practice) => (p.id === selectedId ? "av-picked" : undefined);
  return (
    <section className="av-group">
      <GroupHeader group={group.group} trailing={`${group.rows.length} rower${group.rows.length === 1 ? "" : "s"}`} isOpen={isOpen} onToggle={onToggle} />
      <div className="av-card">
        <table className="av-grid" style={{ ["--av-columns" as string]: practices.length }}>
          <caption className="av-visually-hidden">{name}</caption>
          <thead>
            <tr>
              <td />
              {practices.map((p) => {
                const label = columnLabel(p);
                return (
                  <th key={p.id} scope="col" className={tint(p)}>
                    <button type="button" className="av-pick" aria-pressed={p.id === selectedId} aria-label={`Show ${glanceLabel(p)}`} onClick={() => onPick(p.id)}>
                      <span>{label.day}</span>
                      <span className="av-pick-part">{label.part}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          {isOpen && (
            <tbody>
              {group.rows.map((row) => (
                <tr key={row.member.id}>
                  <th scope="row" className="av-name" title={row.member.displayName}>{shortName(row.member.displayName)}</th>
                  {row.cells.map((cell, index) => (
                    <td key={practices[index].id} className={tint(practices[index])}>
                      <span className={`av-tick av-tick-${cell}`} role="img" aria-label={`${row.member.displayName}, ${glanceLabel(practices[index])}, ${MARKS[cell].spoken}`}>
                        {MARKS[cell].mark}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
          <tfoot>
            <tr>
              <th scope="row" className="av-foot-label">Can come</th>
              {group.canCome.map((count, index) => (
                <td key={practices[index].id} className={tint(practices[index])}>
                  <span className="num" aria-label={`${count} ${name.toLowerCase()} can come ${glanceLabel(practices[index])}`}>{count}</span>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
