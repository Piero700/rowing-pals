// Every size and colour of the shared picture, in one place (the iPhone's Tokens.ShareWeek, Tokens.Size.shareCard*, the
// type styles it uses and the dark palette). The picture is always drawn in the dark palette, whatever the page is
// showing in (the iPhone card sets its colour scheme to dark), so these are fixed values and not the page's CSS
// variables, which turn light with the browser. Sizes are in points: the card is 360 wide and is rendered at 3x, so
// the PNG is 1080 px wide.

export const card = {
  width: 360,
  /** Pixels per point when the picture is made (ImageRenderer scale 3). */
  scale: 3,
  margin: 16,
  /** Between the heading block, the rows and the footer (Tokens.Spacing.loose). */
  sectionGap: 12,
  rowGap: 8,
  rowPadding: 12,
  rowRadius: 12,
  /** The day / time column on the left of a row, and the gap after it (Tokens.Spacing.loose). */
  dayColumn: 52,
  columnGap: 12,
  /** Between a title and the line under it. */
  lineGap: 2,
  /** Between the footer line and the wordmark (Tokens.Spacing.tight). */
  footerGap: 8,
} as const;

/** The dark palette (CLAUDE.md "Current v2 palette"). */
export const ink = {
  ground: "#101114",
  card: "#1b1c21",
  primary: "#f7f8fc",
  secondary: "#bbc0ce",
  brand: "#91b8ff",
} as const;

/** The system font stack the iPhone's SF Pro maps to on the web. */
export const fontFamily = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", system-ui, "Segoe UI", Roboto, sans-serif';

export interface TextStyle {
  size: number;
  weight: number;
  /** Line height in points (the iOS default for the size). */
  line: number;
  /** Letter spacing in em. */
  tracking: number;
  uppercase: boolean;
}

/** Typography.profileName, rowTitle, meta, bodySecondary and overline. */
export const type = {
  heading: { size: 21, weight: 700, line: 25, tracking: 0, uppercase: false },
  rowTitle: { size: 15, weight: 600, line: 20, tracking: 0, uppercase: false },
  meta: { size: 13, weight: 400, line: 18, tracking: 0, uppercase: false },
  body: { size: 15, weight: 400, line: 20, tracking: 0, uppercase: false },
  overline: { size: 13, weight: 500, line: 18, tracking: 0.02, uppercase: true },
} as const satisfies Record<string, TextStyle>;

/** Where a baseline sits in a line (SF's ascent and descent, as fractions of the size). */
export const fontAscent = 0.95;
export const fontDescent = 0.24;

/** Average advance widths, as fractions of the size, for the line breaking (a picture can't measure text before it is
 * drawn, and the same page may be drawn in another system font, so these lean wide: a line breaks a little early rather
 * than running off the card). */
export const glyphWidth = { digit: 0.62, narrow: 0.28, space: 0.28, wide: 0.86, upper: 0.7, lower: 0.54, boldExtra: 1.06 } as const;
