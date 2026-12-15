// The Rowers table's rows and their order. Pure: no DOM, no network.

import type { RowingSide } from "../../rules/calendarTypes";
import type { Answers } from "../../needs/needsYouRules";
import { ROWER_GROUPS, type RowerGroup } from "../../rules/rowerGroup";

export type RosterColumn = "name" | "group" | "side" | "predicted2k" | "change" | "attendance" | "ergKm" | "answered";

export type RosterRow = {
  id: string;
  name: string;
  group: RowerGroup;
  side: RowingSide | null;
  cox: boolean;
  predicted2kMs: number | null;
  changeSeconds: number | null;
  attendance: { attended: number; set: number };
  ergM: number;
  hasErgPosts: boolean;
  /** How many of next week's sessions they answered; null when they weren't asked to any. */
  answered: Answers | null;
};

/** The column headings, with unit and period. */
export const ROSTER_HEADINGS: Record<RosterColumn, string> = {
  name: "Rower",
  group: "Category",
  side: "Side",
  predicted2k: "Predicted 2k",
  change: "2k trend · 4 wks (s/500m)",
  attendance: "Attendance · 4 wks",
  ergKm: "Erg km · 4 wks",
  answered: "Answered next week",
};

/** In the table's order. */
export const ROSTER_COLUMNS: readonly RosterColumn[] = ["name", "group", "side", "predicted2k", "change", "attendance", "ergKm", "answered"];

/** The direction a column starts in: bigger is the interesting end for attendance and erg km. */
export function firstDirection(column: RosterColumn): "asc" | "desc" {
  return column === "attendance" || column === "ergKm" ? "desc" : "asc";
}

/** What a row is ordered by in a column: a number or text, or null when the row has no value there (sorted last). */
function keyOf(row: RosterRow, column: RosterColumn): number | string | null {
  switch (column) {
    case "name":
      return row.name;
    case "group":
      return row.group === "notSet" ? null : ROWER_GROUPS.indexOf(row.group);
    case "side":
      return row.side;
    case "predicted2k":
      return row.predicted2kMs;
    case "change":
      return row.changeSeconds;
    case "attendance":
      return row.attendance.set === 0 ? null : row.attendance.attended / row.attendance.set;
    case "ergKm":
      return row.hasErgPosts ? row.ergM : null;
    case "answered":
      return row.answered === null ? null : row.answered.answered / row.answered.of;
  }
}

const byName = (a: RosterRow, b: RosterRow) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

/** A new list in order: a row with no value in the column goes last in either direction, ties by name. */
export function sortRoster(rows: RosterRow[], by: RosterColumn, dir: "asc" | "desc"): RosterRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = keyOf(a, by);
    const y = keyOf(b, by);
    if (x === null && y === null) return byName(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    const order = typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : (x as number) - (y as number);
    return order === 0 ? byName(a, b) : sign * order;
  });
}
