// Money as the page writes it: whole pence in, "£120", "£60.50", "£1,146" out. The app never takes money (decision 137).

/** "£120", "£60.50", "£1,146", "−£5". */
export function penceText(pence: number): string {
  const sign = pence < 0 ? "−" : "";
  const abs = Math.abs(Math.round(pence));
  const pounds = Math.floor(abs / 100).toLocaleString("en-GB");
  const p = abs % 100;
  return `${sign}£${pounds}${p === 0 ? "" : `.${String(p).padStart(2, "0")}`}`;
}

/** What someone typed as pounds ("185", "£185", "1,020.5", "60.50") as pence, or null when it isn't an amount. */
export function parsePounds(text: string): number | null {
  const plain = text.replace(/[£,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null;
  const [whole, part = ""] = plain.split(".");
  const pence = parseInt(whole, 10) * 100 + parseInt(part.padEnd(2, "0") || "0", 10);
  return Number.isSafeInteger(pence) ? pence : null;
}

/** Pence as a field shows it for changing: "120", "60.50". */
export function poundsInput(pence: number | null): string {
  if (pence === null) return "";
  return pence % 100 === 0 ? String(pence / 100) : (pence / 100).toFixed(2);
}
