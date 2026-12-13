/**
 * Typing a time as digits, with the colon put in for you. Port of Core/Extensions/DurationEntry.swift
 * (and DurationParsing.parseMs from NumberFormatting.swift): digits fill from the right, so "5" reads
 * "0:05", "500" reads "5:00", "2000" reads "20:00"; five or six digits add hours ("13000" -> "1:30:00").
 */

/** The most digits a time takes (hh:mm:ss). */
export const maxDigits = 6;
export const tenthSeparator = ".";

const isDigit = (c: string) => c >= "0" && c <= "9";

/** The digits of whatever was typed or pasted, without leading zeros, at most six. */
export function digitsFrom(text: string): string {
  const digits = [...text].filter(isDigit).join("");
  return digits.replace(/^0+/, "").slice(0, maxDigits);
}

/** What the field shows: "" for no digits, otherwise m:ss or h:mm:ss. */
export function textFromDigits(digits: string): string {
  if (digits === "") return "";
  const padded = "0".repeat(Math.max(0, 3 - digits.length)) + digits;
  const seconds = padded.slice(-2);
  const rest = padded.slice(0, -2);
  if (rest.length <= 2) return `${Number(rest)}:${seconds}`;
  const minutes = rest.slice(-2);
  const hours = rest.slice(0, -2);
  return `${Number(hours)}:${minutes}:${seconds}`;
}

/** The time in milliseconds; null for no digits or seconds of 60 or more ("1:75"). */
export function millisecondsFromDigits(digits: string): number | null {
  if (digits === "") return null;
  const value = Number(digits);
  if (!Number.isInteger(value)) return null;
  const seconds = value % 100;
  if (seconds >= 60) return null;
  const minutesPart = Math.floor(value / 100);
  if (digits.length > 4) {
    const minutes = minutesPart % 100;
    if (minutes >= 60) return null;
    return (Math.floor(minutesPart / 100) * 3600 + minutes * 60 + seconds) * 1000;
  }
  return (minutesPart * 60 + seconds) * 1000;
}

/** The digits that show `ms` (whole seconds): 300,000 -> "500" ("5:00"). */
export function digitsFromMilliseconds(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const text = hours > 0 ? `${hours}${pad(minutes)}${pad(seconds)}` : `${minutes}${pad(seconds)}`;
  return digitsFrom(text);
}

const isMark = (c: string) => c === "." || c === ",";

/** The entry in whatever was typed or pasted: whole digits, then, only with `allowsTenths`, the first "." (or ",") and one digit. */
export function entryFrom(text: string, allowsTenths: boolean): string {
  const markAt = [...text].findIndex(isMark);
  if (!allowsTenths || markAt < 0) {
    return digitsFrom(markAt < 0 ? text : [...text].slice(0, markAt).join(""));
  }
  const chars = [...text];
  const whole = digitsFrom(chars.slice(0, markAt).join(""));
  const tenth = chars.slice(markAt + 1).filter(isDigit).slice(0, 1).join("");
  return whole + tenthSeparator + tenth;
}

/** What the field shows for an entry: "7:02.4"; "7:02." while the tenth is still to come. */
export function textFromEntry(entry: string): string {
  const markAt = entry.indexOf(tenthSeparator);
  if (markAt < 0) return textFromDigits(entry);
  const whole = textFromDigits(entry.slice(0, markAt));
  return (whole === "" ? "0:00" : whole) + entry.slice(markAt);
}

/** An entry in milliseconds; null with no whole seconds or an unreadable time. */
export function millisecondsFromEntry(entry: string): number | null {
  const parts = entry.split(tenthSeparator);
  const wholeMs = millisecondsFromDigits(parts[0] ?? "");
  if (wholeMs === null) return null;
  const parsed = parts.length > 1 ? parseInt(parts[1], 10) : 0;
  const tenth = Number.isNaN(parsed) ? 0 : parsed;
  return wholeMs + tenth * 100;
}

/** The entry that shows `ms`: whole seconds, and the tenth when there is one (402,300 -> "642.3"). */
export function entryFromMilliseconds(ms: number): string {
  const tenth = Math.floor((ms % 1000) / 100);
  const whole = digitsFromMilliseconds(ms);
  return tenth > 0 ? whole + tenthSeparator + String(tenth) : whole;
}

const wholeNumber = /^[0-9]+$/;

/** Parses user-typed duration text ("5:00", "1:05:00", "7:02.4", "47") back to milliseconds; null if not a time yet ("5:"). */
export function parseMs(text: string): number | null {
  const cleaned = text.trim();
  if (cleaned === "") return null;
  const parts = cleaned.split(":");

  const secondsOf = (part: string): { seconds: number; deciseconds: number } | null => {
    const pieces = part.split(".").filter((p) => p !== "");
    if (pieces.length === 0 || !wholeNumber.test(pieces[0])) return null;
    const deciseconds = pieces.length > 1 && wholeNumber.test(pieces[1]) ? parseInt(pieces[1], 10) : 0;
    return { seconds: parseInt(pieces[0], 10), deciseconds };
  };

  switch (parts.length) {
    case 3: {
      if (!wholeNumber.test(parts[0]) || !wholeNumber.test(parts[1])) return null;
      const s = secondsOf(parts[2]);
      if (!s) return null;
      return (parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + s.seconds) * 1000 + s.deciseconds * 100;
    }
    case 2: {
      let minutes: number;
      if (parts[0] === "") minutes = 0;
      else if (wholeNumber.test(parts[0])) minutes = parseInt(parts[0], 10);
      else return null;
      const s = secondsOf(parts[1]);
      if (!s) return null;
      return (minutes * 60 + s.seconds) * 1000 + s.deciseconds * 100;
    }
    case 1:
      return wholeNumber.test(parts[0]) ? parseInt(parts[0], 10) * 1000 : null;
    default:
      return null;
  }
}
