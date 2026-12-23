import { entryFrom, entryFromMilliseconds, millisecondsFromEntry, textFromEntry } from "@web/rules/durationEntry";

export const digits = (text: string, most: number) => text.replace(/\D/g, "").slice(0, most);
/** One decimal point and one place after it: "28.5". */
export const oneDecimal = (text: string) => /^\d{0,2}(\.\d?)?/.exec(text.replace(",", "."))?.[0] ?? "";
export const shownTime = (ms: number) => (ms > 0 ? textFromEntry(entryFromMilliseconds(ms)) : "");
/** The time typed, in milliseconds; null when it isn't one ("0:75"). */
export const typedMs = (text: string): number | null => millisecondsFromEntry(entryFrom(text, true)) || null;
