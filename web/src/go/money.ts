/** Whole pence as pounds: "£120", "£12.50", "£1,250". The app records money; it never takes it. */
export function poundsText(pence: number): string {
  const p = Math.max(0, Math.round(pence));
  const pounds = Math.trunc(p / 100).toLocaleString("en-GB");
  const rest = p % 100;
  return rest === 0 ? `£${pounds}` : `£${pounds}.${String(rest).padStart(2, "0")}`;
}
