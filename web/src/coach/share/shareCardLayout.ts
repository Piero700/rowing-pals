// Where everything on the shared picture goes (ShareWeekCardView, ShareCardRowView and ShareCardFooter, as a plan): line
// breaks, row heights and the card's height. A picture has no layout engine, so the lines are broken here from estimated
// glyph widths, the way SwiftUI's fixedSize(horizontal: false, vertical: true) text wraps on the iPhone.
import { footer, type ShareCardRow } from "../rules/shareCardRules";
import { card, fontAscent, fontDescent, glyphWidth, type, type TextStyle } from "./shareCardTokens";

export interface Line {
  text: string;
  x: number;
  /** The baseline. */
  y: number;
  style: TextStyle;
  colour: "primary" | "secondary" | "brand";
}

export interface RowBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CardLayout {
  width: number;
  height: number;
  lines: Line[];
  boxes: RowBox[];
}

const NARROW = new Set("iljtfI.,:;'|!()[]· ");
const WIDE = new Set("mwMW–—@%");

/** How wide `text` is drawn, in points, estimated. */
export function textWidth(text: string, style: TextStyle): number {
  let em = 0;
  for (const ch of text) {
    if (ch === " ") em += glyphWidth.space;
    else if (/[0-9]/.test(ch)) em += glyphWidth.digit;
    else if (NARROW.has(ch)) em += glyphWidth.narrow;
    else if (WIDE.has(ch)) em += glyphWidth.wide;
    else if (ch !== ch.toLowerCase()) em += glyphWidth.upper;
    else em += glyphWidth.lower;
    em += style.tracking;
  }
  return em * style.size * (style.weight >= 600 ? glyphWidth.boldExtra : 1);
}

/** `text` broken into lines no wider than `max`; a word wider than a line is broken where it must be. */
export function wrap(text: string, style: TextStyle, max: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const tryLine = current === "" ? word : `${current} ${word}`;
    if (textWidth(tryLine, style) <= max) {
      current = tryLine;
      continue;
    }
    if (current !== "") lines.push(current);
    current = word;
    while (textWidth(current, style) > max && current.length > 1) {
      let cut = current.length - 1;
      while (cut > 1 && textWidth(current.slice(0, cut), style) > max) cut -= 1;
      lines.push(current.slice(0, cut));
      current = current.slice(cut);
    }
  }
  if (current !== "") lines.push(current);
  return lines.length === 0 ? [""] : lines;
}

const baseline = (top: number, style: TextStyle) => top + (style.line - (fontAscent + fontDescent) * style.size) / 2 + fontAscent * style.size;

/** The picture: heading and subheading, a card per row ("Nothing planned yet" with none), the footer (left out when `signUp` is
 * false: results ask nobody anything) and wordmark. */
export function layoutCard(heading: string, subheading: string, rows: ShareCardRow[], signUp = true): CardLayout {
  const lines: Line[] = [];
  const boxes: RowBox[] = [];
  const inner = card.width - 2 * card.margin;
  let y: number = card.margin;

  const put = (text: string[], x: number, top: number, style: TextStyle, colour: Line["colour"]) => {
    text.forEach((t, i) => lines.push({ text: t, x, y: baseline(top + i * style.line, style), style, colour }));
    return text.length * style.line;
  };

  // Heading block.
  y += put(wrap(heading, type.heading, inner), card.margin, y, type.heading, "primary") + card.lineGap;
  y += put(wrap(subheading, type.meta, inner), card.margin, y, type.meta, "secondary") + card.sectionGap;

  // Rows.
  if (rows.length === 0) {
    const height = 2 * card.rowPadding + type.body.line;
    boxes.push({ id: "empty", x: card.margin, y, width: inner, height });
    put(["Nothing planned yet"], card.margin + card.rowPadding, y + card.rowPadding, type.body, "secondary");
    y += height;
  }
  rows.forEach((row, i) => {
    if (i > 0) y += card.rowGap;
    const left = card.margin + card.rowPadding;
    const hasDay = row.dayText !== "" || row.timeText !== null;
    const textX = left + (hasDay ? card.dayColumn + card.columnGap : 0);
    const textWidthMax = card.width - card.margin - card.rowPadding - textX;
    const top = y + card.rowPadding;
    let dayHeight = 0;
    if (hasDay) {
      if (row.dayText !== "") dayHeight += put([row.dayText], left, top, type.rowTitle, "brand");
      if (row.timeText !== null) {
        if (dayHeight > 0) dayHeight += card.lineGap;
        put([row.timeText], left, top + dayHeight, type.meta, "brand");
        dayHeight += type.meta.line;
      }
    }
    let textHeight = put(wrap(row.title, type.rowTitle, textWidthMax), textX, top, type.rowTitle, "primary");
    if (row.detail !== null) {
      textHeight += card.lineGap;
      textHeight += put(wrap(row.detail, type.meta, textWidthMax), textX, top + textHeight, type.meta, "secondary");
    }
    const height = 2 * card.rowPadding + Math.max(dayHeight, textHeight);
    boxes.push({ id: row.id, x: card.margin, y, width: inner, height });
    y += height;
  });

  // Footer.
  y += card.sectionGap;
  if (signUp) y += put(wrap(footer, type.meta, inner), card.margin, y, type.meta, "brand") + card.footerGap;
  y += put(["Rowing Pals".toUpperCase()], card.margin, y, type.overline, "primary");

  return { width: card.width, height: y + card.margin, lines, boxes };
}
