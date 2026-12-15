// Port of Core/Services/AnnouncementRules.swift and Core/Models/AnnouncementDuration.swift (decision 75). Announcements'
// arithmetic, free of the network so it can be tested.
import type { ClubRole } from "../../setup/setupService";
import { dayLabel, time, weekdayShort } from "./calendarRules";
import { startOfDay } from "./dates";

/** A coach's notice to every rower in the club: a heading on their Feed, a message under it, and when it comes off. */
export interface Announcement {
  id: string;
  clubId: string;
  heading: string;
  message: string | null;
  expiresAt: Date;
  createdBy: string | null;
  createdAt: Date;
  /** Who sees it: everyone in the club, or the rowers in `squads` (and the club's coaches). */
  audience: "club" | "squads";
  squads: { id: string; name: string }[];
}

/** "Novices, Senior men" for one with squads; null for the whole club. */
export const squadsText = (a: Pick<Announcement, "audience" | "squads">): string | null =>
  a.audience === "club" ? null : a.squads.length === 0 ? "squads no longer in your club" : a.squads.map((s) => s.name).join(", ");

/** How long it stays on rowers' Feeds: 24 hours unless the coach chooses longer, or a day and time of their own. */
export type AnnouncementDuration = "day" | "threeDays" | "week" | "custom";

/** Every duration, in the order the picker shows them (AnnouncementDuration.allCases). */
export const ANNOUNCEMENT_DURATIONS: AnnouncementDuration[] = ["day", "threeDays", "week", "custom"];

export const durationLabel = (d: AnnouncementDuration): string =>
  ({ day: "24 hours", threeDays: "3 days", week: "1 week", custom: "Until…" })[d];

/** In hours; null for a day and time the coach picks. */
export const durationHours = (d: AnnouncementDuration): number | null =>
  ({ day: 24, threeDays: 72, week: 168, custom: null })[d];

export const HEADING_LIMIT = 80;

/** When an announcement posted at `now` comes off the Feed. */
export function expiry(now: Date, duration: AnnouncementDuration, custom: Date): Date {
  const hours = durationHours(duration);
  return hours === null ? custom : new Date(now.getTime() + hours * 60 * 60 * 1000);
}

export const isLive = (a: Pick<Announcement, "expiresAt">, now: Date): boolean => a.expiresAt.getTime() > now.getTime();

/** The ones on the Feed now, newest first. */
export function live(announcements: Announcement[], now: Date): Announcement[] {
  return announcements.filter((a) => isLive(a, now)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();
/** "WED" as "Wed" (Swift's `.capitalized`). */
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

/** "today", "yesterday", "Wed", or "Fri 9 Oct" for longer ago. */
export function postedText(date: Date, now: Date): string {
  if (sameDay(date, now)) return "today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, now.getHours(), now.getMinutes());
  if (sameDay(date, yesterday)) return "yesterday";
  // Whole calendar days between the two, so the week the clocks change still counts 7 days as 7.
  const days = Math.round((startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000);
  if (days < 7) return capitalised(weekdayShort(date));
  return dayLabel(date);
}

/** "Sat 18 Oct, 18:20". */
export const momentText = (date: Date): string => `${dayLabel(date)}, ${time(date)}`;

const ROLE_RANK: Record<ClubRole, number> = { member: 0, admin: 1, co_owner: 2, owner: 3 };

/** Whether this person can edit or delete the club's announcements: its coaches, the owner and co-owners. */
export const canManage = (isCoach: boolean, role: ClubRole): boolean => isCoach || ROLE_RANK[role] >= ROLE_RANK.co_owner;

/** What stops an announcement being saved, in the iPhone's words, or null. `now` is when it is saved. */
export function problem(heading: string, expiresAt: Date, now: Date): string | null {
  const text = heading.trim();
  if (text === "") return "Give it a heading.";
  if ([...text].length > HEADING_LIMIT) return `Keep the heading to ${HEADING_LIMIT} characters.`;
  if (expiresAt.getTime() <= now.getTime()) return "Choose a time in the future for it to come off the Feed.";
  return null;
}

/** "Comes off the Feed Sat 18 Oct, 18:20." */
export const expiryText = (expiresAt: Date): string => `Comes off the Feed ${momentText(expiresAt)}.`;

/** "Sarah Lin · posted Fri 16 Oct, 18:20 · on rowers’ Feeds now" (the editor's line on an existing one). */
export function postedLine(a: Announcement, authorName: string | null, now: Date): string {
  const parts: string[] = [];
  if (authorName) parts.push(authorName);
  parts.push(`posted ${momentText(a.createdAt)}`);
  parts.push(isLive(a, now) ? "on rowers’ Feeds now" : "off the Feed");
  return parts.join(" · ");
}

/** "Sarah Lin · for Novices · posted Fri 16 Oct · until Fri 23 Oct, 18:20", or "… · ended Sat 10 Oct" (the list's line). */
export function listLine(a: Announcement, authorName: string | null, now: Date): string {
  const parts: string[] = [];
  if (authorName) parts.push(authorName);
  if (isLive(a, now)) {
    parts.push(`posted ${dayLabel(a.createdAt)}`);
    parts.push(`until ${momentText(a.expiresAt)}`);
  } else {
    parts.push(`ended ${dayLabel(a.expiresAt)}`);
  }
  const squads = squadsText(a);
  if (squads) parts.splice(authorName ? 1 : 0, 0, `for ${squads}`);
  return parts.join(" · ");
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A moment as a datetime-local input holds it: local "YYYY-MM-DDTHH:mm". */
export const toLocalInput = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The moment a datetime-local input holds, in the browser's zone, or null while it is empty or half typed. */
export function fromLocalInput(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d;
}
