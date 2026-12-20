// Safety (decision 137, part 3): what each rower still needs before going on the water or racing, the words the Rowers
// table and a rower's Safety tab say it with, Remind's message, and the Needs doing lines for outings. Pure: no DOM, no network.
import { ANSWER_LINK, joinNames } from "../needs/remind";
import { parseDay, shortDay } from "../rules/calendarRules";

export type SafetyCategory = "novice" | "senior";
export type SafetyTest = "swim" | "capsize";
export type WaterFlag = "green" | "amber" | "red";

/** One person's safety details as safety_details() gives them. Medical notes are null unless the caller may read them. */
export interface SafetyDetails {
  userId: string;
  emergencyName: string | null;
  emergencyPhone: string | null;
  emergencyRelation: string | null;
  medicalNotes: string | null;
  medicalUpdatedAt: Date | null;
  brNumber: string | null;
  /** "2026-09-14". */
  swimTestOn: string | null;
  capsizeDrillOn: string | null;
  launchDriver: boolean;
  carDriver: boolean;
}

/** What a category needs (club_safety_rules). */
export interface SafetyRule {
  needsSwimTest: boolean;
  needsCapsizeDrill: boolean;
  needsContact: boolean;
  needsBrToRace: boolean;
  needsLaunchDriver: boolean;
}

export type SafetyRules = Record<SafetyCategory, SafetyRule>;

/** The database's defaults: everything, the British Rowing number only for seniors. */
export const DEFAULT_RULES: SafetyRules = {
  novice: { needsSwimTest: true, needsCapsizeDrill: true, needsContact: true, needsBrToRace: false, needsLaunchDriver: true },
  senior: { needsSwimTest: true, needsCapsizeDrill: true, needsContact: true, needsBrToRace: true, needsLaunchDriver: true },
};

export const CATEGORY_NAMES: Record<SafetyCategory, string> = { novice: "Novice", senior: "Senior" };

/** The rules in the order Club › Safety lists them, and what each is called there. */
export const RULE_NAMES: readonly { key: keyof SafetyRule; name: string; when: "water" | "race" }[] = [
  { key: "needsSwimTest", name: "Swim test", when: "water" },
  { key: "needsCapsizeDrill", name: "Capsize drill", when: "water" },
  { key: "needsContact", name: "Emergency contact", when: "water" },
  { key: "needsLaunchDriver", name: "A launch driver on outings", when: "water" },
  { key: "needsBrToRace", name: "British Rowing number", when: "race" },
];

export const TEST_NAMES: Record<SafetyTest, string> = { swim: "Swim test", capsize: "Capsize drill" };

export const FLAG_NAMES: Record<WaterFlag, string> = { green: "Green", amber: "Amber", red: "Red" };
export const WATER_FLAGS: readonly WaterFlag[] = ["green", "amber", "red"];

/** No category counts as novice, as the rest of the app does. */
export const categoryOf = (category: string | null | undefined): SafetyCategory => (category === "senior" ? "senior" : "novice");

/** Nobody has said anything about them yet. */
export const emptyDetails = (userId: string): SafetyDetails => ({
  userId, emergencyName: null, emergencyPhone: null, emergencyRelation: null, medicalNotes: null, medicalUpdatedAt: null,
  brNumber: null, swimTestOn: null, capsizeDrillOn: null, launchDriver: false, carDriver: false,
});

/** An emergency contact counts once it has a name and a phone number. */
export const hasContact = (d: Pick<SafetyDetails, "emergencyName" | "emergencyPhone">): boolean =>
  !!d.emergencyName?.trim() && !!d.emergencyPhone?.trim();

/** What is missing that their category needs. */
export interface Missing {
  swim: boolean;
  capsize: boolean;
  contact: boolean;
  br: boolean;
}

export function missingOf(d: SafetyDetails, rule: SafetyRule): Missing {
  return {
    swim: rule.needsSwimTest && d.swimTestOn === null,
    capsize: rule.needsCapsizeDrill && d.capsizeDrillOn === null,
    contact: rule.needsContact && !hasContact(d),
    br: rule.needsBrToRace && !d.brNumber?.trim(),
  };
}

export const missesAny = (m: Missing): boolean => m.swim || m.capsize || m.contact || m.br;

// MARK: - Words

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "Sep 2026" for a day. */
export function monthText(day: string): string {
  const d = parseDay(day);
  return d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : day;
}

/** "14 Sep 2026" for a day. */
export function fullDayText(day: string): string {
  const d = parseDay(day);
  return d ? `${shortDay(d)} ${d.getFullYear()}` : day;
}

export type Tone = "ok" | "warn" | "faint" | "plain";

/** What a cell or a row says, and how it is coloured. */
export interface StatusText {
  text: string;
  tone: Tone;
}

export const NOT_DONE: StatusText = { text: "Not done", tone: "warn" };
export const NOT_NEEDED: StatusText = { text: "Not needed yet", tone: "faint" };
export const MISSING: StatusText = { text: "Missing", tone: "warn" };

/** A swim test or capsize drill: the month it was done, Not done when needed, else Not needed yet. */
export function testStatus(on: string | null, needed: boolean, long = false): StatusText {
  if (on !== null) return { text: long ? fullDayText(on) : monthText(on), tone: "plain" };
  return needed ? NOT_DONE : NOT_NEEDED;
}

/** A British Rowing number: the number, Missing when needed to race, else Not needed yet. */
export function brStatus(br: string | null, needed: boolean): StatusText {
  if (br?.trim()) return { text: br, tone: "plain" };
  return needed ? MISSING : NOT_NEEDED;
}

/** An emergency contact: ✓ once added (the table), Missing when needed, else Not needed yet. */
export function contactStatus(d: Pick<SafetyDetails, "emergencyName" | "emergencyPhone">, needed: boolean): StatusText {
  if (hasContact(d)) return { text: "✓", tone: "ok" };
  return needed ? MISSING : NOT_NEEDED;
}

/** "£120", "£48.50". */
export function penceText(pence: number): string {
  const pounds = Math.floor(Math.abs(pence) / 100);
  const rest = Math.abs(pence) % 100;
  const sign = pence < 0 ? "−" : "";
  const whole = pounds.toLocaleString("en-GB");
  return rest === 0 ? `${sign}£${whole}` : `${sign}£${whole}.${String(rest).padStart(2, "0")}`;
}

// MARK: - Money owed (admins only)

export type FeeStatus = "owed" | "says_paid" | "part_paid" | "paid" | "waived" | "declined";

export interface FeeRow {
  userId: string;
  status: FeeStatus;
  dueP: number;
  paidP: number;
}

/** Still to pay: what's due less what's paid, for anyone who hasn't paid in full (saying so isn't paying until confirmed). */
export const stillOwed = (r: Pick<FeeRow, "status" | "dueP" | "paidP">): number =>
  r.status === "owed" || r.status === "says_paid" || r.status === "part_paid" ? Math.max(0, r.dueP - r.paidP) : 0;

/** Each person's total still owed across every fee. */
export function owedByPerson(rows: readonly FeeRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) out.set(r.userId, (out.get(r.userId) ?? 0) + stillOwed(r));
  return out;
}

/** One fee on a rower's Safety tab. */
export interface RowerFee {
  feeId: string;
  title: string;
  status: FeeStatus;
  dueP: number;
  paidP: number;
  dueOn: string | null;
}

/** "£120 · was due 11 Dec", "✓ Paid £48", "Says they've paid · £120", "Waived". */
export function rowerFeeStatus(f: RowerFee, today: string): StatusText {
  const due = f.dueOn ? parseDay(f.dueOn) : null;
  const when = due ? ` · ${f.dueOn! < today ? "was due" : "due"} ${shortDay(due)}` : "";
  switch (f.status) {
    case "paid":
      return { text: `✓ Paid ${penceText(f.paidP)}`, tone: "ok" };
    case "waived":
      return { text: "Waived", tone: "faint" };
    case "declined":
      return { text: "Not this time", tone: "faint" };
    case "says_paid":
      return { text: `Says they’ve paid · ${penceText(stillOwed(f))}`, tone: "plain" };
    case "part_paid":
      return { text: `${penceText(stillOwed(f))} left${when}`, tone: f.dueOn !== null && f.dueOn < today ? "warn" : "plain" };
    case "owed":
      return { text: `${penceText(stillOwed(f))}${when}`, tone: f.dueOn !== null && f.dueOn < today ? "warn" : "plain" };
  }
}

// MARK: - Remind

/** The rower's side of what's missing: they add a contact or number themselves; a test is done with the club. */
export function remindText(people: readonly { firstName: string; missing: Missing }[]): string {
  const names = joinNames(people.map((p) => p.firstName).filter(Boolean));
  const hi = `Hi${names ? ` ${names}` : ""},`;
  const add: string[] = [];
  if (people.some((p) => p.missing.contact)) add.push("an emergency contact");
  if (people.some((p) => p.missing.br)) add.push("your British Rowing number");
  const tests: string[] = [];
  if (people.some((p) => p.missing.swim)) tests.push("a swim test");
  if (people.some((p) => p.missing.capsize)) tests.push("a capsize drill");
  const parts: string[] = [];
  if (add.length > 0) parts.push(`can you add ${joinNames(add)} in Rowing Pals? ${ANSWER_LINK}`);
  if (tests.length > 0) parts.push(`${add.length > 0 ? "You" : "you"} still need ${joinNames(tests)} before going on the water: ask your novice captain when the next one is.`);
  return parts.length === 0 ? hi : `${hi} ${parts.join(" ")}`;
}

/** WhatsApp with the message filled in; the coach picks the chat. */
export const remindSafetyLink = (people: readonly { firstName: string; missing: Missing }[]): string =>
  `https://wa.me/?text=${encodeURIComponent(remindText(people))}`;

// MARK: - Needs doing

/** An outing as Needs doing looks at it. */
export interface OutingForSafety {
  id: string;
  title: string;
  startsAt: Date;
  /** Null for nobody yet. */
  launchDriverId: string | null;
  /** Those who said they're available. */
  comingIds: readonly string[];
  /** Everyone it's for (rowers only). */
  audienceIds: readonly string[];
}

export type SafetyNeedKind = "safetyTests" | "launchDriver";

/** A Needs doing line, as plain data: the wiring turns it into the page's own line. */
export interface SafetyNeedLine {
  kind: SafetyNeedKind;
  /** The same across loads while it's about the same outing. */
  key: string;
  /** Changes when what it says changes, so a ✓ holds only while it's still true. */
  stamp: string;
  practiceId: string;
  title: string;
  startsAt: Date;
  /** Who it is about: the rowers coming without a test; none for a launch driver. */
  rowerIds: string[];
  noSwimTest: string[];
  noCapsizeDrill: string[];
  /** "2 rowers coming have no swim test", "No launch driver yet". */
  text: string;
  /** The button: "See who" or "Pick a driver". */
  action: string;
}

const rowers = (n: number) => (n === 1 ? "1 rower coming has" : `${n} rowers coming have`);

function testsText(swim: number, capsize: number): string {
  if (swim > 0 && capsize > 0) {
    return swim === capsize ? `${rowers(swim)} no swim test or capsize drill` : `${rowers(swim)} no swim test, ${capsize} no capsize drill`;
  }
  return swim > 0 ? `${rowers(swim)} no swim test` : `${rowers(capsize)} no capsize drill`;
}

/** The outings (not yet started) with rowers coming who lack a swim test or capsize drill their category needs, and those
 * with no launch driver where the rowers' category needs one. Rowers with no details count as having done neither. */
export function safetyNeedLines(input: {
  outings: readonly OutingForSafety[];
  details: ReadonlyMap<string, SafetyDetails>;
  categoryOf: (userId: string) => SafetyCategory;
  rules: SafetyRules;
  now: Date;
}): SafetyNeedLine[] {
  const { outings, details, rules, now } = input;
  const lines: SafetyNeedLine[] = [];
  for (const o of [...outings].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    if (o.startsAt <= now) continue;
    const noSwim: string[] = [];
    const noCapsize: string[] = [];
    for (const id of o.comingIds) {
      const d = details.get(id) ?? emptyDetails(id);
      const rule = rules[input.categoryOf(id)];
      if (rule.needsSwimTest && d.swimTestOn === null) noSwim.push(id);
      if (rule.needsCapsizeDrill && d.capsizeDrillOn === null) noCapsize.push(id);
    }
    const base = { practiceId: o.id, title: o.title, startsAt: o.startsAt };
    if (noSwim.length > 0 || noCapsize.length > 0) {
      const who = [...new Set([...noSwim, ...noCapsize])].sort();
      lines.push({
        ...base, kind: "safetyTests", key: `safetyTests:${o.id}`, stamp: `${noSwim.slice().sort().join(",")}|${noCapsize.slice().sort().join(",")}`,
        rowerIds: who, noSwimTest: noSwim, noCapsizeDrill: noCapsize, text: testsText(noSwim.length, noCapsize.length), action: "See who",
      });
    }
    // Whoever it's for decides: anyone coming, or with no answers yet everyone asked; a session for nobody yet goes by both rules.
    const people = o.comingIds.length > 0 ? o.comingIds : o.audienceIds;
    const needsDriver = people.length > 0
      ? people.some((id) => rules[input.categoryOf(id)].needsLaunchDriver)
      : rules.novice.needsLaunchDriver || rules.senior.needsLaunchDriver;
    if (o.launchDriverId === null && needsDriver) {
      lines.push({
        ...base, kind: "launchDriver", key: `launchDriver:${o.id}`, stamp: "none", rowerIds: [], noSwimTest: [], noCapsizeDrill: [],
        text: "No launch driver yet", action: "Pick a driver",
      });
    }
  }
  return lines;
}

// MARK: - The Rowers table

/** One row's safety, for the Rowers table: never medical notes. */
export interface RowSafety {
  category: SafetyCategory;
  details: SafetyDetails;
  rule: SafetyRule;
  missing: Missing;
}

export function rowSafety(userId: string, category: string | null | undefined, details: ReadonlyMap<string, SafetyDetails>, rules: SafetyRules): RowSafety {
  const c = categoryOf(category);
  const found = details.get(userId);
  const d = found ? { ...found, medicalNotes: null, medicalUpdatedAt: null } : emptyDetails(userId);
  return { category: c, details: d, rule: rules[c], missing: missingOf(d, rules[c]) };
}
