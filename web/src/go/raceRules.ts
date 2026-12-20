import { dayName, firstName } from "./goData";

export type VehicleKind = "trailer" | "minibus" | "car";

export interface MyVehicle {
  kind: VehicleKind;
  label: string | null;
  driverId: string | null;
  leavesAt: string | null;
  leavesFrom: string | null;
  loadAt: Date | null;
  note: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** "06:15" from the database's "06:15:00". */
export const clockText = (time: string): string => time.slice(0, 5);

/** "Ann’s car", "Minibus", "Your car", or the label the coach gave it. */
export function vehicleTitle(v: MyVehicle, me: string, names: Record<string, string>): string {
  if (v.label?.trim()) return v.label.trim();
  if (v.kind === "trailer") return "Trailer";
  if (v.kind === "minibus") return "Minibus";
  if (v.driverId === me) return "Your car";
  const driver = v.driverId ? names[v.driverId] : null;
  return driver ? `${firstName(driver)}’s car` : "Car";
}

/** "Leaves Uni Village 06:15 · with Fay Fox", or for the driver "You’re driving · Leaves … · taking Fay Fox". */
export function vehicleLine(v: MyVehicle, me: string, passengers: string[], names: Record<string, string>): string {
  const others = passengers.filter((p) => p !== me).map((p) => names[p]).filter(Boolean);
  const leaves = v.leavesFrom || v.leavesAt
    ? ["Leaves", v.leavesFrom?.trim() || null, v.leavesAt ? clockText(v.leavesAt) : null].filter(Boolean).join(" ")
    : null;
  const driving = v.driverId === me;
  const driver = !driving && v.kind !== "car" && v.driverId && names[v.driverId] ? `driven by ${names[v.driverId]}` : null;
  const load = v.kind === "trailer" && v.loadAt ? `Load the trailer ${dayName(`${v.loadAt.getFullYear()}-${pad(v.loadAt.getMonth() + 1)}-${pad(v.loadAt.getDate())}`)} ${pad(v.loadAt.getHours())}:${pad(v.loadAt.getMinutes())}` : null;
  const company = others.length === 0 ? null : driving ? `taking ${others.join(", ")}` : `with ${others.join(", ")}`;
  return [driving ? "You’re driving" : null, load, leaves, driver, company].filter(Boolean).join(" · ");
}

/** "You’re in the W8+", "You’re coxing the W8+", or both boats when there are two. */
export function crewText(crews: { boatName: string; cox: boolean }[]): string | null {
  if (crews.length === 0) return null;
  const parts = crews.map((c) => (c.cox ? `coxing the ${c.boatName}` : `in the ${c.boatName}`));
  return `You’re ${parts.join(" and ")}`;
}
