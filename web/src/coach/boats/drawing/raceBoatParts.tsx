// Port of DesignSystem/RaceBoatParts.swift: the pieces of a race-graphic boat (decision 113) as SVG elements: the
// water with its buoy lines, the slender hull every boat shares, an oar at the catch with its rigger and blade, a
// rower seen from above, the cox, a ring and an athlete tag. Colours are `--boat-*` tokens (classes `rb-*` in
// tokens.css); only the boat's own colour (the coach's data, decision 87) is set inline.

import type { CSSProperties, ReactElement } from "react";
import { RACE, TAG_SIZES } from "../../tokens";
import type { TagSize } from "../../tokens";
import type { RaceBoatGeometry } from "./raceBoatGeometry";

export interface Point {
  x: number;
  y: number;
}

/**
 * A fill or stroke that is the coach's boat colour when there is one (set inline: it is data), brand blue when it is
 * the viewer (`isMine`), else a token class `rb-<fallback>`; `extra` classes are kept either way.
 */
export function paintProps(
  property: "fill" | "stroke", colour: string | null, isMine: boolean, fallbackClass: string, extra = "",
): { className: string; style?: CSSProperties } {
  const inline = colour !== null && !isMine;
  const base = isMine ? `rb-mine-${property}` : inline ? "" : fallbackClass;
  return { className: [base, extra].filter(Boolean).join(" "), style: inline ? { [property]: colour } : undefined };
}

const num = (n: number) => Math.round(n * 1000) / 1000;

/** Open water across `width` x `height`: faint grid lines and a buoy line along the top and bottom, every fifth buoy yellow. */
export function Water({ width, height }: { width: number; height: number }): ReactElement {
  const lines: ReactElement[] = [];
  for (let x = RACE.gridStart; x < width; x += RACE.gridEvery) {
    lines.push(<line key={`g${x}`} className="rb-grid" x1={x} y1={0} x2={x} y2={height} strokeWidth={1} />);
  }
  const buoys: ReactElement[] = [];
  for (const y of [RACE.buoyInset, height - RACE.buoyInset]) {
    let index = 0;
    for (let x = RACE.buoyInset; x < width; x += RACE.buoyEvery) {
      buoys.push(
        <circle
          key={`b${y}-${index}`}
          className={index % RACE.buoyMarker === 0 ? "rb-buoy-mark" : "rb-buoy"}
          cx={x}
          cy={y}
          r={RACE.buoyRadius}
        />,
      );
      index += 1;
    }
  }
  return (
    <g>
      <rect className="rb-water" x={0} y={0} width={width} height={height} />
      {lines}
      {buoys}
    </g>
  );
}

/** The hull's outline from `left` to `right`: pointed at both ends, fullest in the middle. */
export function hullPath(left: number, right: number, y: number, half: number): string {
  const length = right - left;
  const p = (x: number, yy: number) => `${num(x)} ${num(yy)}`;
  return [
    `M ${p(left, y)}`,
    `C ${p(left + length * 0.06, y - half * 0.45)} ${p(left + length * 0.25, y - half)} ${p(left + length * 0.5, y - half)}`,
    `C ${p(left + length * 0.75, y - half)} ${p(right - length * 0.06, y - half * 0.45)} ${p(right, y)}`,
    `C ${p(right - length * 0.06, y + half * 0.45)} ${p(left + length * 0.75, y + half)} ${p(left + length * 0.5, y + half)}`,
    `C ${p(left + length * 0.25, y + half)} ${p(left + length * 0.06, y + half * 0.45)} ${p(left, y)}`,
    "Z",
  ].join(" ");
}

/** The wake trailing the stern. */
export function Wake({ stern, y }: { stern: number; y: number }): ReactElement {
  const d =
    `M ${num(stern - 2)} ${num(y - 1.5)} L ${num(stern - 2 - RACE.wakeLength)} ${num(y - 1.5 - RACE.wakeSpread)} ` +
    `M ${num(stern - 2)} ${num(y + 1.5)} L ${num(stern - 2 - RACE.wakeLength)} ${num(y + 1.5 + RACE.wakeSpread)}`;
  return <path className="rb-wake" d={d} strokeWidth={RACE.wakeLine} strokeLinecap="round" fill="none" />;
}

/** The cleaver blade's outline in (along the shaft, across it) units of a blade 18 long. */
const BLADE_OUTLINE: readonly (readonly [number, number])[] = [[0, 0.6], [5, 2.5], [16, 4.3], [18, 2], [18, -2.4], [7, -1.9], [0, -0.8]];

/**
 * One oar at the catch for the seat whose pin is at `x`, above the hull (`up`) or below it: the splash, the shaft,
 * the blade in `bladeColour`, and the wing rigger. Also returns the handle, where the rower's arm goes.
 */
export function oar(
  x: number, y: number, up: boolean, g: RaceBoatGeometry, bladeColour: string | null, key: string,
): { handle: Point; node: ReactElement } {
  const side = up ? -1 : 1;
  const k = g.scale;
  const angle = (RACE.catchAngle * Math.PI) / 180;
  const pin = { x, y: y + side * g.pinOffset };
  const d = { dx: Math.sin(angle), dy: side * Math.cos(angle) };
  const handle = { x: pin.x - d.dx * g.inboard, y: pin.y - d.dy * g.inboard };
  const neck = { x: pin.x + d.dx * g.outboard, y: pin.y + d.dy * g.outboard };
  const splash = { x: neck.x + (d.dx * g.bladeLength) / 2, y: neck.y + (d.dy * g.bladeLength) / 2 };

  let n = { dx: -d.dy, dy: d.dx };
  if (n.dx > 0) n = { dx: -n.dx, dy: -n.dy };
  const bk = g.bladeLength / 18;
  const blade = BLADE_OUTLINE.map(([u, v], i) => {
    const px = neck.x + d.dx * u * bk + n.dx * v * bk;
    const py = neck.y + d.dy * u * bk + n.dy * v * bk;
    return `${i === 0 ? "M" : "L"} ${num(px)} ${num(py)}`;
  }).join(" ") + " Z";

  const gunwale = y + side * g.halfBeam * 0.8;
  const pr = RACE.pinRadius * k;
  const node = (
    <g key={key}>
      <ellipse className="rb-puddle" cx={splash.x} cy={splash.y} rx={RACE.puddleWidth * k} ry={RACE.puddleHeight * k} />
      <line
        className="rb-oar" x1={handle.x} y1={handle.y} x2={neck.x} y2={neck.y}
        strokeWidth={RACE.oarLine * k} strokeLinecap="round"
      />
      <path
        d={blade} {...paintProps("fill", bladeColour, false, "rb-blade", "rb-blade-edge")}
        strokeWidth={RACE.bladeEdgeLine} strokeLinejoin="round"
      />
      <path
        className="rb-rigger-line"
        d={`M ${num(x - 0.55 * g.ppm)} ${num(gunwale)} L ${num(pin.x)} ${num(pin.y)} L ${num(x + 0.25 * g.ppm)} ${num(gunwale)}`}
        strokeWidth={RACE.riggerLine * k} strokeLinejoin="round" fill="none"
      />
      <circle className="rb-rigger-fill" cx={pin.x} cy={pin.y} r={pr} />
    </g>
  );
  return { handle, node };
}

function Cap({ cx, cy, r }: { cx: number; cy: number; r: number }): ReactElement {
  return <circle className="rb-cap" cx={cx} cy={cy} r={r} strokeWidth={RACE.figureEdge} />;
}

/** A ring round a person in the boat: yours in brand blue; when crewing, the seat being chosen for (solid) or an empty seat (dashed) in white. */
export function Ring(
  { cx, cy, scale, variant = "mine", lineWidth = RACE.ringLine, dash }:
  { cx: number; cy: number; scale: number; variant?: "mine" | "seat"; lineWidth?: number; dash?: readonly number[] },
): ReactElement {
  return (
    <circle
      className={variant === "mine" ? "rb-ring-mine" : "rb-ring-seat"}
      cx={cx} cy={cy} r={RACE.ringRadius * scale} fill="none" strokeWidth={lineWidth}
      strokeDasharray={dash && dash.length > 0 ? dash.join(" ") : undefined}
    />
  );
}

/**
 * A rower at the catch facing the stern (left): legs folded under, shoulders forward over the knees, arms out to the
 * handles (one each side when sculling), and a white cap. Returns where the rower is centred, for the tag's leader.
 */
export function rower(
  handles: readonly Point[], y: number, sculls: boolean, kit: string | null, isMine: boolean, k: number, key: string,
): { centre: number; node: ReactElement } {
  const ppm = k * RACE.figureScaleBase;
  const shoulders = Math.min(...handles.map((h) => h.x)) + 0.42 * ppm;
  const hips = shoulders + 0.45 * ppm;
  const legs = [-RACE.legSpread * k, RACE.legSpread * k].map((dy) => (
    <path
      key={`leg${dy}`} className="rb-legs" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={RACE.legLine * k}
      d={`M ${num(hips)} ${num(y + dy)} L ${num(shoulders - 1.5 * k)} ${num(y + dy * 2)} L ${num(shoulders - 7 * k)} ${num(y + dy)}`}
    />
  ));
  const first = handles[0] ?? { x: 0, y: 0 };
  const targets = sculls ? [...handles].sort((a, b) => a.y - b.y) : [first, first];
  const arms = targets.slice(0, 2).map((handle, i) => {
    const dy = (i === 0 ? -1 : 1) * RACE.shoulderSpread * k;
    return (
      <line
        key={`arm${i}`} {...paintProps("stroke", kit, isMine, "rb-kit-stroke")} x1={shoulders} y1={y + dy} x2={handle.x} y2={handle.y}
        strokeWidth={RACE.armLine * k} strokeLinecap="round"
      />
    );
  });
  const centre = shoulders + 1 * k;
  const node = (
    <g key={key}>
      {legs}
      {arms}
      <ellipse
        {...paintProps("fill", kit, isMine, "rb-kit-fill", "rb-figure-edge")} cx={shoulders + 3.2 * k} cy={y}
        rx={RACE.bodyWidth * k} ry={RACE.bodyLength * k} strokeWidth={RACE.figureEdge}
      />
      <Cap cx={shoulders - 2.4 * k} cy={y} r={RACE.headRadius * k} />
      {isMine ? <Ring cx={centre} cy={y} scale={k} /> : null}
    </g>
  );
  return { centre, node };
}

/** The cox, sitting low in the stern facing the crew (right). */
export function cox(x: number, y: number, kit: string | null, isMine: boolean, k: number, key: string): ReactElement {
  return (
    <g key={key}>
      <ellipse
        {...paintProps("fill", kit, isMine, "rb-kit-fill", "rb-figure-edge")} cx={x - 1 * k} cy={y} rx={3.6 * k} ry={5 * k} strokeWidth={RACE.figureEdge}
      />
      <Cap cx={x + 3.5 * k} cy={y} r={3.3 * k} />
      {isMine ? <Ring cx={x} cy={y} scale={k} /> : null}
    </g>
  );
}

/**
 * The width of a name in capitals at the tag's size. The iPhone measures the text; a browser can't before it draws, so
 * this is an estimate for heavy capitals (about 0.7 of the font size a character, plus the tracking).
 */
export function tagNameWidth(name: string, font: number = RACE.tagNameFont): number {
  return [...name.toUpperCase()].length * (font * 0.7 + RACE.tagTracking);
}

/** The name, cut with … when the tag would be wider than `room`. */
export function fittedName(name: string, font: number, room: number): string {
  if (tagNameWidth(name, font) <= room) return name;
  const letters = [...name];
  while (letters.length > 1 && tagNameWidth(`${letters.join("")}…`, font) > room) letters.pop();
  return `${letters.join("")}…`;
}

/** An athlete tag centred under `x` at `top`, kept inside `0...bounds`: the seat's mark in a light block, then the name in
 * capitals, and when crewing their 2k. */
export function Tag(
  { x, top, mark, name, time, isMine, bounds, size = TAG_SIZES.normal, widest = Infinity }:
  { x: number; top: number; mark: string; name: string; time?: string; isMine: boolean; bounds: number; size?: TagSize; widest?: number },
): ReactElement {
  const timeWidth = time ? tagNameWidth(time, size.name) + RACE.tagPadding : 0;
  const shown = fittedName(name, size.name, widest - size.block - timeWidth - RACE.tagPadding * 2);
  const nameWidth = tagNameWidth(shown, size.name) + RACE.tagPadding * 2;
  const width = size.block + nameWidth + timeWidth;
  const left = Math.min(Math.max(x - width / 2, RACE.buoyInset), bounds - width - RACE.buoyInset);
  const middle = top + size.height / 2;
  return (
    <g className="rb-tag-group">
      <rect className={isMine ? "rb-tag-mine" : "rb-tag"} x={left} y={top} width={width} height={size.height} rx={RACE.tagCorner} />
      <rect className="rb-tag-block" x={left} y={top} width={size.block} height={size.height} rx={RACE.tagCorner} />
      <text className="rb-tag-mark" x={left + size.block / 2} y={middle} fontSize={size.mark} textAnchor="middle" dominantBaseline="central">
        {mark}
      </text>
      <text
        className={isMine ? "rb-tag-name rb-tag-name-mine" : "rb-tag-name"} x={left + size.block + nameWidth / 2} y={middle}
        fontSize={size.name} letterSpacing={RACE.tagTracking} textAnchor="middle" dominantBaseline="central"
      >
        {shown.toUpperCase()}
      </text>
      {time ? (
        <text className="rb-tag-time" x={left + width - RACE.tagPadding} y={middle} fontSize={size.name} textAnchor="end" dominantBaseline="central">
          {time}
        </text>
      ) : null}
    </g>
  );
}

/** On a rower who hasn't said they can come (?), or says they can't (✕), above their shoulder. */
export function SeatMarkBadge({ cx, cy, scale, text }: { cx: number; cy: number; scale: number; text: string }): ReactElement {
  const x = cx + RACE.seatMarkOut * scale;
  const y = cy - RACE.seatMarkOut * scale;
  return (
    <g className="rb-seat-mark">
      <circle className="rb-tag-block" cx={x} cy={y} r={RACE.seatMarkRadius} />
      <text className="rb-tag-mark" x={x} y={y} fontSize={RACE.seatMarkFont} textAnchor="middle" dominantBaseline="central">{text}</text>
    </g>
  );
}
