// Port of DesignSystem/BoatPalette.swift: boat colours (decision 87). A coach colours a boat so it is easy to pick
// out; these are the ready swatches on the crewing screen. Any other colour comes from the browser's colour input
// (`<input type="color">`, which gives "#rrggbb"). The database keeps "#RRGGBB". A boat's colour is the coach's data,
// not one of the app's accent roles.

export interface Swatch {
  name: string;
  hex: string;
}

export const SWATCHES: readonly Swatch[] = [
  { name: "Red", hex: "#E5484D" },
  { name: "Orange", hex: "#F76B15" },
  { name: "Yellow", hex: "#FFC53D" },
  { name: "Green", hex: "#30A46C" },
  { name: "Teal", hex: "#12A594" },
  { name: "Blue", hex: "#0090FF" },
  { name: "Navy", hex: "#3E63DD" },
  { name: "Purple", hex: "#8E4EC6" },
  { name: "Pink", hex: "#D6409F" },
  { name: "Brown", hex: "#A07553" },
  { name: "Grey", hex: "#8B8D98" },
  { name: "White", hex: "#F0F0F3" },
  { name: "Black", hex: "#1C1C1F" },
];

/** BoatPalette.normalised: "#RRGGBB" in capitals, or null for none or anything else. */
export function normalisedColour(input: string | null | undefined): string | null {
  if (input === null || input === undefined) return null;
  const value = input.replace(/^[ \t]+|[ \t]+$/g, "").toUpperCase();
  return /^#[0-9A-F]{6}$/.test(value) ? value : null;
}

/** BoatPalette.name: "Red", or "Custom colour" for one that isn't a swatch; null for none. */
export function boatColourName(input: string | null | undefined): string | null {
  const value = normalisedColour(input);
  if (value === null) return null;
  return SWATCHES.find((swatch) => swatch.hex === value)?.name ?? "Custom colour";
}
