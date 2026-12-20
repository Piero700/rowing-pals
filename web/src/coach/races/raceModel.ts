// Races (decision 137): what the Races list, a race's Entries and Travel tabs and Needs doing work out from what is read.
// Pure: the service reads, these say what it means. Money is whole pence; days are "YYYY-MM-DD" local days.
import { addDays, dayLabel, dayText, parseDay, time } from "../rules/calendarRules";
import type { RowerCategory } from "../rules/calendarTypes";
import { joinNames } from "../needs/remind";
import { firstName } from "../rules/names";

// MARK: - What is read

/** A race as the Races list and its page read it, with this build's columns (null before the migration has run). */
export interface Race {
  id: string;
  clubId: string;
  name: string;
  firstDay: string;
  lastDay: string;
  place: string | null;
  squadIds: string[];
  entriesCloseOn: string | null;
  /** Per seat, in pence. */
  entryFeePence: number | null;
  travelPublishedAt: Date | null;
}

/** A crew's boat on the race (a session boat on the race's outing). */
export interface RaceBoat {
  id: string;
  eventId: string;
  sessionId: string;
  name: string;
  boatType: string;
  /** The club's boat it uses, from the Fleet; null when none is linked. */
  fleetItemId: string | null;
  /** Seat 0 is the cox. */
  seats: { seat: number; userId: string }[];
}

export interface RaceEntry {
  boatId: string;
  category: string | null;
  enteredAt: Date | null;
}

export interface Person {
  id: string;
  name: string;
  category: RowerCategory | null;
}

export interface FleetItem {
  id: string;
  kind: "boat" | "oars";
  name: string;
  boatType: string | null;
  condition: "ok" | "attention" | "out";
}

/** The race's entry fee in Payments: everyone's status. */
export interface RaceFee {
  id: string;
  eventId: string;
  members: { userId: string; status: FeeStatus }[];
}
export type FeeStatus = "owed" | "says_paid" | "part_paid" | "paid" | "waived" | "declined";

export type VehicleKind = "trailer" | "minibus" | "car";

export interface Vehicle {
  id: string;
  eventId: string;
  kind: VehicleKind;
  label: string | null;
  driverId: string | null;
  /** Counting the driver. */
  seats: number;
  /** "06:15". */
  leavesAt: string | null;
  leavesFrom: string | null;
  loadAt: Date | null;
  note: string | null;
  position: number;
  boatIds: string[];
  itemIds: string[];
}

export interface Driver {
  userId: string;
  drives: "no" | "car";
  seats: number | null;
}

/** Per category, whether a British Rowing number is needed to race (club_safety_rules). */
export type BrRules = Partial<Record<RowerCategory, boolean>>;

// MARK: - Money

/** "£12", "£12.50", "£1,080". */
export function poundsText(pence: number): string {
  const pounds = Math.floor(Math.abs(pence) / 100);
  const rest = Math.abs(pence) % 100;
  const whole = pounds.toLocaleString("en-GB");
  return `${pence < 0 ? "-" : ""}£${whole}${rest === 0 ? "" : `.${String(rest).padStart(2, "0")}`}`;
}

/** What a coach typed as pounds: "12", "£12.50", " 8.5 " → pence; "" → null; anything else → undefined. */
export function parsePounds(text: string): number | null | undefined {
  const t = text.trim().replace(/^£\s*/, "").replace(/,/g, "");
  if (t === "") return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return undefined;
  const [whole, part = ""] = t.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

/** Pence as the box shows it: 1200 → "12", 1250 → "12.50". */
export const poundsInput = (pence: number | null): string => (pence === null ? "" : poundsText(pence).slice(1).replace(/,/g, ""));

// MARK: - Crews and British Rowing numbers

/** A boat someone is in. */
export const isCrewed = (b: RaceBoat): boolean => b.seats.length > 0;

/** Everyone in the race's crews, coxes included, once each. */
export function crewIds(boats: readonly RaceBoat[]): string[] {
  const out = new Set<string>();
  for (const b of boats) for (const s of b.seats) out.add(s.userId);
  return [...out];
}

/** Who is a cox in any of the race's boats. */
export function coxIds(boats: readonly RaceBoat[]): Set<string> {
  return new Set(boats.flatMap((b) => b.seats.filter((s) => s.seat === 0).map((s) => s.userId)));
}

/** Whether a rower of this category needs a number to race: the club's rule; a rower with no category counts as senior. */
export const needsBr = (category: RowerCategory | null, rules: BrRules): boolean => rules[category ?? "senior"] ?? category !== "novice";

export interface BrCheck {
  crew: number;
  /** Those without a number who need one, by name. */
  missing: Person[];
  /** Whether everyone in the crew has a number. */
  allHave: boolean;
}

/** Who in a set of rowers is missing a British Rowing number the club needs. `numbers` is null when they can't be read. */
export function brCheck(ids: readonly string[], people: ReadonlyMap<string, Person>, numbers: ReadonlyMap<string, string>, rules: BrRules): BrCheck {
  const missing: Person[] = [];
  let have = 0;
  for (const id of ids) {
    if (numbers.get(id)) {
      have++;
      continue;
    }
    const person = people.get(id) ?? { id, name: "Someone", category: null };
    if (needsBr(person.category, rules)) missing.push(person);
  }
  missing.sort(byName);
  return { crew: ids.length, missing, allHave: have === ids.length };
}

export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" });

/** "✓ All 9", "2 missing", "Not needed" (nobody in the crew needs one yet), and the tone it shows in. */
export function brText(check: BrCheck, all = true): { text: string; tone: Tone } {
  if (check.crew === 0) return { text: "–", tone: "faint" };
  if (check.missing.length > 0) return { text: `${check.missing.length} missing`, tone: "warn" };
  if (check.allHave) return { text: all ? `✓ All ${check.crew}` : "✓ All", tone: "ok" };
  return { text: "Not needed", tone: "faint" };
}

export type Tone = "ok" | "warn" | "faint" | "sec";

/** WhatsApp, with the message filled in: "Hi Eve and Fay, can you add your British Rowing number in Rowing Pals before
 * Head of the Cam? rowingpals.com/go". */
export function remindBrLink(names: string[], race: string): string {
  const firsts = joinNames(names.map(firstName).filter(Boolean));
  return `https://wa.me/?text=${encodeURIComponent(`Hi${firsts ? ` ${firsts}` : ""}, can you add your British Rowing number in Rowing Pals before ${race}? rowingpals.com/go`)}`;
}

/** "Remind Eve Elm and Fay Fox to add their number". */
export const remindBrLabel = (names: string[]): string =>
  names.length > 3 ? `Remind the ${names.length} to add their number` : `Remind ${joinNames(names)} to add ${names.length === 1 ? "their number" : "their numbers"}`;

// MARK: - Entries

export interface EntryRow {
  boat: RaceBoat;
  /** The Fleet boat's name, "Yare". */
  hull: string | null;
  crewed: boolean;
  category: string | null;
  entered: boolean;
  br: BrCheck;
  /** Seats × the fee per seat; null with no fee set. */
  feePence: number | null;
}

export function entryRows(
  boats: readonly RaceBoat[], entries: ReadonlyMap<string, RaceEntry>, people: ReadonlyMap<string, Person>, numbers: ReadonlyMap<string, string>,
  rules: BrRules, feePerSeat: number | null, fleet: ReadonlyMap<string, FleetItem>,
): EntryRow[] {
  return boats.map((boat) => {
    const entry = entries.get(boat.id);
    const ids = [...new Set(boat.seats.map((s) => s.userId))];
    return {
      boat,
      hull: boat.fleetItemId ? fleet.get(boat.fleetItemId)?.name ?? null : null,
      crewed: ids.length > 0,
      category: entry?.category ?? null,
      entered: !!entry?.enteredAt,
      br: brCheck(ids, people, numbers, rules),
      feePence: feePerSeat === null || ids.length === 0 ? null : feePerSeat * ids.length,
    };
  });
}

/** Paid (or waived) of everyone owing; declined rows don't count. */
export function feeProgress(fee: RaceFee | null): { paid: number; of: number } | null {
  if (!fee) return null;
  const rows = fee.members.filter((m) => m.status !== "declined");
  return { paid: rows.filter((m) => m.status === "paid" || m.status === "waived").length, of: rows.length };
}

/** "6 of 9 paid", "✓ All paid", "Not in Payments yet", "–". */
export function feeText(fee: RaceFee | null, feePerSeat: number | null, crewed: number): { text: string; tone: Tone } {
  const p = feeProgress(fee);
  if (p) return p.of > 0 && p.paid === p.of ? { text: "✓ All paid", tone: "ok" } : { text: `${p.paid} of ${p.of} paid`, tone: "warn" };
  if (feePerSeat !== null && crewed > 0) return { text: "Not in Payments yet", tone: "faint" };
  return { text: "–", tone: "faint" };
}

/** Crew members not yet on the race's entry fee (crewed since it was added). */
export function notOnFee(boats: readonly RaceBoat[], fee: RaceFee | null): string[] {
  if (!fee) return crewIds(boats);
  const on = new Set(fee.members.map((m) => m.userId));
  return crewIds(boats).filter((id) => !on.has(id));
}

// MARK: - The Races list

/** How many days ahead an entries-closing date counts as close: it is in colour and comes up in Needs doing. */
export const CLOSING_SOON_DAYS = 14;

export interface RaceData {
  races: Race[];
  boats: RaceBoat[];
  /** null: the entries table isn't there yet (the migration hasn't run). */
  entries: Map<string, RaceEntry> | null;
  people: Map<string, Person>;
  /** null: the numbers can't be read. */
  numbers: Map<string, string> | null;
  rules: BrRules;
  fees: Map<string, RaceFee>;
  /** How many vehicles each race has. */
  vehicles: Map<string, number>;
}

export interface RaceRow {
  race: Race;
  crews: number;
  entered: number;
  enteredText: { text: string; tone: Tone };
  closes: { text: string; tone: Tone };
  br: { text: string; tone: Tone };
  fees: { text: string; tone: Tone };
  travel: { text: string; tone: Tone };
}

/** Whether the closing date is today or within the next fortnight. */
export function closingSoon(closesOn: string | null, today: Date): boolean {
  if (!closesOn) return false;
  const day = dayText(today);
  return closesOn >= day && closesOn <= dayText(addDays(today, CLOSING_SOON_DAYS));
}

const dayOf = (text: string): string => {
  const d = parseDay(text);
  return d ? dayLabel(d) : text;
};

export function raceRow(race: Race, data: RaceData, today: Date): RaceRow {
  const boats = data.boats.filter((b) => b.eventId === race.id && isCrewed(b));
  const crews = boats.length;
  const entered = data.entries ? boats.filter((b) => !!data.entries?.get(b.id)?.enteredAt).length : 0;
  const closed = race.entriesCloseOn !== null && race.entriesCloseOn < dayText(today);
  const soon = closingSoon(race.entriesCloseOn, today);
  const enteredText = ((): { text: string; tone: Tone } => {
    if (crews === 0) return { text: "No crews yet", tone: "faint" };
    if (entered === crews) return { text: `✓ ${entered} of ${crews}`, tone: "ok" };
    return { text: `${entered} of ${crews}`, tone: soon || closed ? "warn" : "faint" };
  })();
  const closes = ((): { text: string; tone: Tone } => {
    if (!race.entriesCloseOn) return { text: "–", tone: "faint" };
    if (closed) return { text: "Closed", tone: "faint" };
    return { text: dayOf(race.entriesCloseOn), tone: soon && entered < crews ? "warn" : "sec" };
  })();
  const br = crews === 0 || data.numbers === null
    ? { text: "–", tone: "faint" as Tone }
    : brText(brCheck(crewIds(boats), data.people, data.numbers, data.rules), false);
  const fees = feeText(data.fees.get(race.id) ?? null, race.entryFeePence, crews);
  const vehicleCount = data.vehicles.get(race.id) ?? 0;
  const travel = ((): { text: string; tone: Tone } => {
    if (race.travelPublishedAt) return { text: "✓ Published", tone: "ok" };
    if (vehicleCount > 0) return { text: "Not published", tone: "warn" };
    return crews === 0 ? { text: "–", tone: "faint" } : { text: "Not started", tone: "faint" };
  })();
  return { race, crews, entered, enteredText, closes, br, fees, travel };
}

/** Coming up (soonest first) and past (latest first): a race is past once its last day has gone. */
export function splitRaces(races: readonly Race[], today: Date): { coming: Race[]; past: Race[] } {
  const day = dayText(today);
  const coming = races.filter((r) => r.lastDay >= day).sort((a, b) => a.firstDay.localeCompare(b.firstDay) || byName(a, b));
  const past = races.filter((r) => r.lastDay < day).sort((a, b) => b.firstDay.localeCompare(a.firstDay) || byName(a, b));
  return { coming, past };
}

/** A race for the squad picked: whole-club races count for every squad. */
export const raceForSquad = (race: Race, squad: string): boolean => squad === "all" || race.squadIds.length === 0 || race.squadIds.includes(squad);

/** "2026/27 season": a season runs from September. */
export function seasonText(today: Date): string {
  const start = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")} season`;
}

// MARK: - Needs doing

export type RaceNeedKind = "raceEntriesClosing" | "raceBrMissing";

/** One line for This week's Needs doing, as plain data. */
export interface RaceNeedLine {
  /** Stable across loads and unique: what a ✓ is remembered by. */
  key: string;
  kind: RaceNeedKind;
  eventId: string;
  /** The line's bold name: the race. */
  name: string;
  /** "Entries close Mon 11 Jan · W8+ and NM4+ not entered yet", "2 rowers in the W8+ have no British Rowing number". */
  text: string;
  /** What is true now, in short: a ✓ lapses when it changes. */
  stamp: string;
  /** The button: "Open entries" or "See who". */
  fixLabel: "Open entries" | "See who";
  /** Where the button goes. */
  link: string;
  /** The race's first day, for ordering. */
  day: string;
  boatIds: string[];
  /** The rowers a British Rowing line is about. */
  rowerIds: string[];
}

export const raceLink = (eventId: string, tab?: RaceTab): string => `/races/${eventId}${tab ? `?tab=${tab}` : ""}`;
export type RaceTab = "who" | "boats" | "entries" | "travel";

/** Entries closing within 14 days with crews not entered, and crews with rowers missing a needed British Rowing number,
 * for every race still to come. Needs the entries table: before the migration there are no lines. */
export function raceNeedLines(data: RaceData, today: Date): RaceNeedLine[] {
  if (data.entries === null) return [];
  const out: RaceNeedLine[] = [];
  const { coming } = splitRaces(data.races, today);
  for (const race of coming) {
    const boats = data.boats.filter((b) => b.eventId === race.id && isCrewed(b));
    if (boats.length === 0) continue;
    const notEntered = boats.filter((b) => !data.entries?.get(b.id)?.enteredAt);
    if (notEntered.length > 0 && closingSoon(race.entriesCloseOn, today)) {
      const names = notEntered.map((b) => b.name);
      out.push({
        key: `raceEntries:${race.id}`, kind: "raceEntriesClosing", eventId: race.id, name: race.name, day: race.firstDay,
        text: `Entries close ${dayOf(race.entriesCloseOn!)} · ${joinNames(names)} not entered yet`,
        stamp: `${race.entriesCloseOn}|${notEntered.map((b) => b.id).sort().join(",")}`,
        fixLabel: "Open entries", link: raceLink(race.id, "entries"), boatIds: notEntered.map((b) => b.id), rowerIds: [],
      });
    }
    if (data.numbers === null) continue;
    for (const boat of boats) {
      const check = brCheck([...new Set(boat.seats.map((s) => s.userId))], data.people, data.numbers, data.rules);
      if (check.missing.length === 0) continue;
      const n = check.missing.length;
      out.push({
        key: `raceBr:${boat.id}`, kind: "raceBrMissing", eventId: race.id, name: race.name, day: race.firstDay,
        text: n === 1 ? `${check.missing[0].name} in the ${boat.name} has no British Rowing number` : `${n} rowers in the ${boat.name} have no British Rowing number`,
        stamp: check.missing.map((p) => p.id).sort().join(","),
        fixLabel: "See who", link: raceLink(race.id, "entries"), boatIds: [boat.id], rowerIds: check.missing.map((p) => p.id),
      });
    }
  }
  return out;
}

// MARK: - Travel

/** Passenger seats: the seats less the driver's. */
export const passengerSeats = (v: Vehicle): number => Math.max(0, v.seats - (v.driverId ? 1 : 0));

export interface TravelPlan {
  /** Passengers by vehicle id. */
  passengers: Map<string, string[]>;
  /** Free passenger seats by vehicle id. */
  free: Map<string, number>;
  /** Everyone in a crew who isn't driving and has no seat, by name. */
  noSeat: Person[];
  /** Free seats in every vehicle together. */
  totalFree: number;
  /** Everyone travelling: in a crew, driving or seated. */
  travelling: number;
}

export function travelPlan(
  vehicles: readonly Vehicle[], seats: readonly { vehicleId: string; userId: string }[], boats: readonly RaceBoat[], people: ReadonlyMap<string, Person>,
): TravelPlan {
  const passengers = new Map<string, string[]>(vehicles.map((v) => [v.id, []]));
  for (const s of seats) passengers.get(s.vehicleId)?.push(s.userId);
  const nameOf = (id: string) => people.get(id)?.name ?? "Someone";
  for (const [id, list] of passengers) passengers.set(id, list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en-GB", { sensitivity: "base" })));
  const free = new Map(vehicles.map((v) => [v.id, Math.max(0, passengerSeats(v) - (passengers.get(v.id)?.length ?? 0))]));
  const drivers = new Set(vehicles.map((v) => v.driverId).filter((d): d is string => d !== null));
  const seated = new Set(seats.map((s) => s.userId));
  const crew = crewIds(boats);
  const noSeat = crew.filter((id) => !drivers.has(id) && !seated.has(id)).map((id) => people.get(id) ?? { id, name: "Someone", category: null }).sort(byName);
  const travelling = new Set([...crew, ...drivers, ...seated]).size;
  return { passengers, free, noSeat, totalFree: [...free.values()].reduce((a, b) => a + b, 0), travelling };
}

const KIND_NAMES: Record<VehicleKind, string> = { trailer: "Trailer", minibus: "Minibus", car: "Car" };
export const vehicleKindName = (k: VehicleKind): string => KIND_NAMES[k];

/** "Trailer", "Minibus", "Ann's car", or the label it was given. */
export function vehicleTitle(v: Vehicle, people: ReadonlyMap<string, Person>): string {
  if (v.label) return v.label;
  if (v.kind === "car" && v.driverId) {
    const first = firstName(people.get(v.driverId)?.name ?? "");
    if (first) return `${first}’s car`;
  }
  return KIND_NAMES[v.kind];
}

/** "Fri 22 Jan, 17:00". */
export const loadText = (d: Date): string => `${dayLabel(d)}, ${time(d)}`;

/** "Leaves boathouse 06:00", "Leaves 06:00", "Leaves boathouse", or null. */
export function leavesText(v: Pick<Vehicle, "leavesAt" | "leavesFrom">): string | null {
  const parts = [v.leavesFrom, v.leavesAt].filter(Boolean);
  return parts.length === 0 ? null : `Leaves ${parts.join(" ")}`;
}

/** "1 seat free", "2 seats free", "Full". */
export const freeText = (n: number): string => (n === 0 ? "Full" : n === 1 ? "1 seat free" : `${n} seats free`);

/** Who can drive: those who said Car (with their seats), and whoever is driving a vehicle, by name. */
export function canDrive(drivers: readonly Driver[], vehicles: readonly Vehicle[], people: ReadonlyMap<string, Person>): { person: Person; text: string; driving: Vehicle | null; seats: number | null }[] {
  const ids = new Set<string>();
  for (const d of drivers) if (d.drives === "car") ids.add(d.userId);
  for (const v of vehicles) if (v.driverId) ids.add(v.driverId);
  return [...ids].map((id) => {
    const person = people.get(id) ?? { id, name: "Someone", category: null };
    const driving = vehicles.find((v) => v.driverId === id) ?? null;
    const said = drivers.find((d) => d.userId === id && d.drives === "car");
    const seats = said?.seats ?? null;
    const text = driving && driving.kind !== "car" ? (driving.kind === "trailer" ? "Tow" : KIND_NAMES[driving.kind]) : seats ? `Car · ${seats} seats` : "Car";
    return { person, text, driving, seats };
  }).sort((a, b) => byName(a.person, b.person));
}
