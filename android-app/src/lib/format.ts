/** Numbers as the app writes them. Distances are whole metres and times are milliseconds until they get here. */
export const grouped = (value: number): string => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const metres = (value: number): string => `${grouped(value)}m`;

/** "7:02.4", "1:05:00"; the tenth goes once there are hours. */
export function duration(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const hours = Math.floor(tenths / 36_000);
  const minutes = Math.floor((tenths % 36_000) / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  const two = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}.${tenths % 10}`;
}

export type PaceDisplay = "split" | "watts";
export function watts(splitMs: number): number {
  return splitMs > 0 ? Math.round(2.8 / (splitMs / 500_000) ** 3) : 0;
}
export function pace(splitMs: number | null | undefined, display: PaceDisplay): string {
  if (!splitMs || splitMs <= 0) return "—";
  return display === "split" ? duration(splitMs) : `${watts(splitMs)}W`;
}
export const splitOf = (timeMs: number, distanceM: number): number => (distanceM > 0 ? Math.round((timeMs * 500) / distanceM) : 0);
export const plural = (count: number, one: string, many = `${one}s`): string => `${grouped(count)} ${count === 1 ? one : many}`;

export type DistanceUnit = "metres" | "kilometres";
/** A leaderboard total, its unit apart so it can be drawn smaller: "116,250" "m", or "116.3" "km". */
export const distanceParts = (value: number, unit: DistanceUnit) => (unit === "metres" ? { value: grouped(value), unit: "m" } : { value: (Math.round(value / 100) / 10).toFixed(1), unit: "km" });
export function distanceIn(value: number, unit: DistanceUnit): string {
  const parts = distanceParts(value, unit);
  return parts.value + parts.unit;
}
export const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
