// The Rowers table's rows, their order and what Export CSV writes. Pure: no DOM, no network.

import type { CompareRow } from "../../compare/compareModel";
import type { Answers } from "../../needs/needsYouRules";
import { ROWING_SIDE_LABELS, type WorkoutAttendance } from "../../rules/calendarTypes";
import { attendancePercent, durationMsText, roundHalfAway } from "../../rules/coachingRules";
import { GROUP_NAMES, ROWER_GROUPS, type RowerGroup } from "../../rules/rowerGroup";
import { missingText } from "../../shared/display";
import { brStatus, contactStatus, penceText, testStatus, type RowSafety } from "../../safety/safetyRules";
import { dayMonth } from "../dayMonth";

export type SafetyColumn = "brNumber" | "swimTest" | "capsizeDrill" | "contact" | "owes";
export type RosterColumn = "name" | "side" | "twoK" | "line" | "trend" | "attended" | "ergKm" | "answered" | SafetyColumn;

export interface RosterRow extends CompareRow {
  /** How many of next week's sessions they answered; null when they weren't asked to any. */
  answered: Answers | null;
  /** Their safety details (decision 137); null while they can't be read, or before the database has them. Never medical notes. */
  safety?: RowSafety | null;
  /** What they still owe in pence, for admins; null for anyone else. */
  owesP?: number | null;
}

/** The columns safety adds (decision 137): only there once the database has them, and Owes only for admins. */
export const SAFETY_COLUMNS: readonly SafetyColumn[] = ["brNumber", "swimTest", "capsizeDrill", "contact", "owes"];

/** In the table's order. */
export const ROSTER_COLUMNS: readonly RosterColumn[] = ["name", "side", "twoK", "line", "trend", "attended", "ergKm", "answered", ...SAFETY_COLUMNS];

/** A column's plain name, as the Columns menu lists it. */
export const COLUMN_NAMES: Record<RosterColumn, string> = {
  name: "Rower", side: "Side", twoK: "2k now", line: "2k · 8 wks", trend: "2k trend", attended: "Attended", ergKm: "Erg km", answered: "Answered",
  brNumber: "British Rowing no.", swimTest: "Swim test", capsizeDrill: "Capsize drill", contact: "Emergency contact", owes: "Owes",
};

/** The columns there is something for: safety ones once the database has them, Owes only for admins. */
export function availableColumns(o: { safety: boolean; owes: boolean }): RosterColumn[] {
  return ROSTER_COLUMNS.filter((c) => (c === "owes" ? o.owes : (SAFETY_COLUMNS as readonly RosterColumn[]).includes(c) ? o.safety : true));
}

/** A column's heading, with the period it covers. */
export function headingOf(column: RosterColumn, period: string): string {
  switch (column) {
    case "trend":
      return `2k trend · ${period} (s/500m)`;
    case "attended":
    case "ergKm":
      return `${COLUMN_NAMES[column]} · ${period}`;
    case "answered":
      return "Answered · next week";
    default:
      return COLUMN_NAMES[column];
  }
}

/** The 8-week line is a picture: everything else sorts. */
export const sorts = (column: RosterColumn): boolean => column !== "line";

/** The direction a column starts in: bigger is the interesting end for attendance, erg km and what's owed. */
export function firstDirection(column: RosterColumn): "asc" | "desc" {
  return column === "attended" || column === "ergKm" || column === "owes" ? "desc" : "asc";
}

/** "4 of 5 · 80%", or that there were no sessions to attend. The table and a rower's page say it the same way. */
export function attendedText(count: WorkoutAttendance): string {
  const percent = attendancePercent(count);
  return percent === null ? missingText("none", "sessions") : `${count.attended} of ${count.set} · ${percent}%`;
}

// MARK: - Category

export type CategoryChoice = "all" | "cox" | RowerGroup;

/** The categories there is somebody in, in order: the four groups, Coxes, then Not set. */
export function categoryOptions(rows: readonly Pick<RosterRow, "group" | "isCox">[]): { id: CategoryChoice; name: string }[] {
  const groups = ROWER_GROUPS.filter((g) => rows.some((r) => r.group === g)).map((g) => ({ id: g as CategoryChoice, name: GROUP_NAMES[g] }));
  const coxes = rows.some((r) => r.isCox) ? [{ id: "cox" as const, name: "Coxes" }] : [];
  return [{ id: "all", name: "All" }, ...groups.filter((g) => g.id !== "notSet"), ...coxes, ...groups.filter((g) => g.id === "notSet")];
}

export const inCategory = <T extends Pick<RosterRow, "group" | "isCox">>(rows: T[], choice: CategoryChoice): T[] =>
  choice === "all" ? rows : rows.filter((r) => (choice === "cox" ? r.isCox : r.group === choice));

// MARK: - Order

/** What a row is ordered by in a column: a number or text, or null when the row has no value there (sorted last). */
function keyOf(row: RosterRow, column: RosterColumn): number | string | null {
  switch (column) {
    case "name":
    case "line":
      return row.name;
    case "side":
      return row.side;
    case "twoK":
      return row.twoKMs;
    case "trend":
      return row.improved;
    case "attended":
      return row.attendance.set === 0 ? null : row.attendance.attended / row.attendance.set;
    case "ergKm":
      return row.hasErgPosts || row.volumeM > 0 ? row.volumeM : null;
    case "answered":
      return row.answered === null ? null : row.answered.answered / row.answered.of;
    case "brNumber":
      return row.safety?.details.brNumber?.trim() || null;
    case "swimTest":
      return row.safety?.details.swimTestOn ?? null;
    case "capsizeDrill":
      return row.safety?.details.capsizeDrillOn ?? null;
    case "contact":
      // Missing first when ascending: who needs chasing.
      if (!row.safety) return null;
      return row.safety.missing.contact ? 0 : contactStatus(row.safety.details, false).tone === "ok" ? 2 : 1;
    case "owes":
      return row.owesP ? row.owesP : null;
  }
}

const byName = (a: RosterRow, b: RosterRow) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);

/** A new list in order: a row with no value in the column goes last in either direction, ties by name. */
export function sortRoster(rows: readonly RosterRow[], by: RosterColumn, dir: "asc" | "desc"): RosterRow[] {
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

// MARK: - Export CSV

const percent = (n: number, of: number) => roundHalfAway((n / of) * 100);

/** A column's headings and a row's values: a figure and what it is out of get a column each, so a spreadsheet can count
 *  them. A value that isn't there is left empty. */
function csvColumn(column: RosterColumn, period: string, days: readonly Date[]): { heads: string[]; cells: (r: RosterRow) => (string | number)[] } {
  switch (column) {
    case "name":
      return { heads: ["Rower", "Category"], cells: (r) => [r.name, GROUP_NAMES[r.group]] };
    case "side":
      return { heads: ["Side"], cells: (r) => [r.side === null ? "" : ROWING_SIDE_LABELS[r.side]] };
    case "twoK":
      return {
        heads: ["2k now", "2k now ± (s)", "2k now is from"],
        cells: (r) => (r.twoKMs === null ? ["", "", ""] : [durationMsText(r.twoKMs), r.twoKRange?.replace(/\D/g, "") ?? "", r.twoKIsTest ? "Test" : "Prediction"]),
      };
    case "line":
      return {
        heads: days.map((d) => `2k ${dayMonth(d)}`),
        cells: (r) => days.map((d) => {
          const at = r.line.find((p) => p.day.getTime() === d.getTime());
          return at ? durationMsText(Math.round(at.seconds) * 1000) : "";
        }),
      };
    case "trend":
      return { heads: [headingOf(column, period)], cells: (r) => [r.improved ?? ""] };
    case "attended":
      return {
        heads: [headingOf(column, period), `Out of · ${period}`, `Attended % · ${period}`],
        cells: ({ attendance: a }) => (a.set === 0 ? ["", "", ""] : [a.attended, a.set, percent(a.attended, a.set)]),
      };
    case "ergKm":
      return { heads: [headingOf(column, period)], cells: (r) => [r.hasErgPosts || r.volumeM > 0 ? (r.volumeM / 1000).toFixed(1) : ""] };
    case "answered":
      return { heads: [headingOf(column, period), "Asked · next week"], cells: ({ answered: a }) => (a === null ? ["", ""] : [a.answered, a.of]) };
    // Safety: what the table says, a day as the day itself. Never medical notes, nor the contact's name or number.
    case "brNumber":
      return { heads: [COLUMN_NAMES[column]], cells: (r) => [r.safety ? brStatus(r.safety.details.brNumber, r.safety.rule.needsBrToRace).text : ""] };
    case "swimTest":
      return { heads: [COLUMN_NAMES[column]], cells: (r) => [r.safety ? r.safety.details.swimTestOn ?? testStatus(null, r.safety.rule.needsSwimTest).text : ""] };
    case "capsizeDrill":
      return { heads: [COLUMN_NAMES[column]], cells: (r) => [r.safety ? r.safety.details.capsizeDrillOn ?? testStatus(null, r.safety.rule.needsCapsizeDrill).text : ""] };
    case "contact":
      return {
        heads: [COLUMN_NAMES[column]],
        cells: (r) => {
          if (!r.safety) return [""];
          const s = contactStatus(r.safety.details, r.safety.rule.needsContact);
          return [s.tone === "ok" ? "Added" : s.text];
        },
      };
    case "owes":
      return { heads: [`${COLUMN_NAMES[column]} (£)`], cells: (r) => [r.owesP ? (r.owesP / 100).toFixed(2) : r.owesP === 0 ? "0.00" : ""] };
  }
}

/** What the Owes cell says: "£120", or nothing owed. */
export const owesText = (pence: number | null | undefined): string | null => (pence ? penceText(pence) : null);

/** One value as a CSV holds it. Text a spreadsheet would run as a formula ("=…", "+…") is marked as text. */
function csvCell(value: string | number): string {
  const text = typeof value === "number" ? String(value) : /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** What the table shows, as a CSV: its columns, its rows, in its order. `days` are the 8-week line's. */
export function rosterCsv(rows: readonly RosterRow[], columns: readonly RosterColumn[], period: string, days: readonly Date[]): string {
  const parts = columns.map((c) => csvColumn(c, period, days));
  const lines = [parts.flatMap((p) => p.heads), ...rows.map((r) => parts.flatMap((p) => p.cells(r)))];
  // The mark at the start tells Excel the file is UTF-8, so names and "±" read right.
  return `﻿${lines.map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
