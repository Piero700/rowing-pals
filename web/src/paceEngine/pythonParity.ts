// Port of PythonParity.swift: small pieces of Python behaviour the engine depends on, kept in one place so every
// divergence between the languages is visible. Each one silently changes results if replaced with the "obvious"
// JavaScript equivalent (Math.round, toFixed, Array.sort with a boolean comparator, ms / 86,400,000).

/** |x| = mantissa × 2^exponent, exactly. x must be finite. */
function decompose(x: number): { mantissa: bigint; exponent: number } {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const high = view.getUint32(0);
  const low = view.getUint32(4);
  const biased = (high >>> 20) & 0x7ff;
  const fraction = (BigInt(high & 0xfffff) << 32n) | BigInt(low);
  if (biased === 0) return { mantissa: fraction, exponent: -1074 };
  return { mantissa: fraction | (1n << 52n), exponent: biased - 1075 };
}

/** round(|x| × 10^digits) on the exact binary value, ties to even — what C's printf (and so Swift's
 *  `String(format:)` and Python's `round`) does. `toFixed` breaks exact ties upwards instead. */
function scaledHalfEven(x: number, digits: number): bigint {
  const { mantissa, exponent } = decompose(Math.abs(x));
  const scaled = mantissa * 10n ** BigInt(digits);
  if (exponent >= 0) return scaled << BigInt(exponent);
  const divisor = 1n << BigInt(-exponent);
  const quotient = scaled / divisor;
  const twiceRemainder = (scaled % divisor) * 2n;
  if (twiceRemainder > divisor) return quotient + 1n;
  if (twiceRemainder === divisor) return quotient + (quotient & 1n);
  return quotient;
}

function isNegative(x: number): boolean {
  return x < 0 || Object.is(x, -0);
}

/** `String(format: "%.<digits>f", x)` for a finite x: correctly rounded, ties to even, "-0.0" kept. */
export function formatFixed(x: number, digits: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  const text = scaledHalfEven(x, digits).toString().padStart(digits + 1, "0");
  const whole = text.slice(0, text.length - digits);
  const sign = isNegative(x) ? "-" : "";
  return digits > 0 ? `${sign}${whole}.${text.slice(text.length - digits)}` : `${sign}${whole}`;
}

/** `String(format: "%+.<digits>f", x)`. */
export function formatSigned(x: number, digits: number): string {
  const text = formatFixed(x, digits);
  return text.startsWith("-") ? text : `+${text}`;
}

/** Swift's `Int(x)`: truncation toward zero. */
export function truncate(x: number): number {
  return Math.trunc(x);
}

/** Python's `round(x, digits)`: the exact binary value correctly rounded, ties to even. `Math.round(x * 100) / 100`
 *  is NOT equivalent — the multiplication adds its own error and Math.round breaks ties towards +∞. */
export function pyRound(x: number, digits: number): number {
  if (!Number.isFinite(x)) return x;
  return Number(formatFixed(x, digits));
}

/** Python's float floor division `a // b` (CPython `float_floor_div`). JS `%` is C's fmod. */
export function pyFloorDiv(a: number, b: number): number {
  let mod = a % b;
  let div = (a - mod) / b;
  if (mod !== 0) {
    if (b < 0 !== mod < 0) {
      mod += b;
      div -= 1.0;
    }
  }
  if (div !== 0) {
    let floorDiv = Math.floor(div);
    if (div - floorDiv > 0.5) floorDiv += 1.0;
    return floorDiv;
  }
  return isNegative(a / b) ? -0 : 0;
}

/** Python's built-in `sum()` of floats as the golden vectors were generated (Python 3.9): plain left-to-right
 *  addition, in the order given. */
export function pySum(values: readonly number[]): number {
  let total = 0.0;
  for (const value of values) total += value;
  return total;
}

/** Python's two-argument `min(a, b)`: the first argument on a tie. */
export function pyMin(a: number, b: number): number {
  return b < a ? b : a;
}

/** Python's two-argument `max(a, b)`: the first argument on a tie (matters for -0.0 / 0.0). */
export function pyMax(a: number, b: number): number {
  return b > a ? b : a;
}

/** Python's `min(items, key=...)`: the FIRST element with the smallest key. */
export function firstMin<T>(items: readonly T[], areInIncreasingOrder: (a: T, b: T) => boolean): T | null {
  let best: T | null = null;
  let found = false;
  for (const item of items) {
    if (!found) {
      best = item;
      found = true;
    } else if (areInIncreasingOrder(item, best as T)) {
      best = item;
    }
  }
  return best;
}

/** Python's `max(items, key=...)`: the FIRST element with the largest key. */
export function firstMax<T>(items: readonly T[], areInIncreasingOrder: (a: T, b: T) => boolean): T | null {
  let best: T | null = null;
  let found = false;
  for (const item of items) {
    if (!found) {
      best = item;
      found = true;
    } else if (areInIncreasingOrder(best as T, item)) {
      best = item;
    }
  }
  return best;
}

/** Python's `sorted()`, which is stable, from a strict "comes before" predicate. Equal elements keep their order. */
export function stableSorted<T>(items: readonly T[], areInIncreasingOrder: (a: T, b: T) => boolean): T[] {
  return items
    .map((element, offset) => ({ element, offset }))
    .sort((lhs, rhs) => {
      if (areInIncreasingOrder(lhs.element, rhs.element)) return -1;
      if (areInIncreasingOrder(rhs.element, lhs.element)) return 1;
      return lhs.offset - rhs.offset;
    })
    .map((entry) => entry.element);
}

/** Python's `format(x, "g")` — C's `%g` at the default precision of 6 significant digits. */
export function pyG(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return isNegative(x) ? "-0" : "0";
  const exponent = Number(Math.abs(x).toExponential(5).split("e")[1]);
  const trim = (text: string) => (text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text);
  if (exponent < -4 || exponent >= 6) {
    const [mantissa, power] = x.toExponential(5).split("e");
    const digits = power.replace(/^[+-]/, "").padStart(2, "0");
    return `${trim(mantissa)}e${power.startsWith("-") ? "-" : "+"}${digits}`;
  }
  return trim(formatFixed(x, 5 - exponent));
}

/** Python's `repr()` of the number a caller passed, for warning text. */
export function pyRepr(x: number): string {
  if (Number.isFinite(x) && x === Math.round(x) && Math.abs(x) < 1e15) return String(Math.trunc(x));
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  return String(x);
}

/** Whole metres with thousands separators, as Swift's `.formatted(.number.grouping(.automatic))` in en_GB. */
export function groupThousands(value: number): string {
  const sign = value < 0 ? "-" : "";
  return sign + String(Math.abs(Math.trunc(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Calendar-day arithmetic on the LOCAL calendar (the browser's zone, as Swift's `Calendar.current`). Python
 * compares `date` objects; never divide a millisecond difference by 86,400,000, which is wrong across the March
 * and October clock changes. The local year, month and day are read and counted as UTC days, so every calendar
 * day is exactly one apart whatever its length in hours.
 */
export const CalendarDays = {
  /** A day number — the equivalent of Python's `date.toordinal()`, up to a constant. */
  number(date: Date): number {
    return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  },

  /** `date.isoformat()`: "YYYY-MM-DD" on the local calendar. */
  iso(date: Date): string {
    const year = String(date.getFullYear()).padStart(4, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  },
};
