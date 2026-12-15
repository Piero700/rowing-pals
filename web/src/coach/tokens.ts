/** Numbers the coach web app's code needs (the stylesheet has its own copies in tokens.css). */
export const WIDE_MIN_PX = 1024;

/** Needs doing's thresholds (spec §2.2; the V1 board's), changed here and nowhere else. */
export const NEEDS = {
  /** A rower under this share of practices attended is a "coming less" line. */
  attendanceBelow: 0.7,
  /** ...counted over at least this many practices (Excused left out). */
  minPractices: 4,
  /** Predicted 2k split change in s/500m at or under which a rower is "getting faster" (Phase 3). */
  fasterBy: -0.3,
  /** The look-back for attendance and progress, in weeks. */
  weeks: 4,
  /** A rower with no erg session in this many days (and no declared best) is a "No erg posts" line. */
  noErgDays: 90,
  /** How far back a register nobody took is still asked for, in days, and how long after the session ends. */
  registerDays: 7,
  registerAfterMs: 2 * 60 * 60 * 1000,
  /** A practice next week turns amber when fewer than this share of its audience can come. */
  amberBelow: 0.5,
  /** The page asks for fresh data when it opens and the last load is older than this. */
  staleMs: 30_000,
} as const;

/** Port of Tokens.Boat (the sizes round a boat's seat buttons and strip). Crewing's wide scale cap is Tokens.Wide. */
export const BOAT = {
  selectedLineWidth: 2.2,
  dash: [4, 3],
  /** The bar under a boat that scrolls, showing where you are along it. */
  sidewaysBarHeight: 3,
  /** The least a tap target may be. */
  minTap: 44,
  /** ⇄ beside an oar when crewing with custom rigging (its tap target is `minTap`). */
  flipButton: 26,
  /** Holding a seat this long (ms) starts dragging it, so a tap or a scroll never does. */
  dragHoldMs: 250,
  /** Moving further than this (px) before the hold ends is a scroll, not a drag. */
  dragSlop: 8,
} as const;

/** Tokens.Wide.crewPointsPerMetreMax: the largest scale the crewing page draws a boat at when it fills a wide pane. */
export const CREW_POINTS_PER_METRE_MAX = 45;

/**
 * Port of Tokens.Boat.Race (decision 113): the race-graphic boat, every boat to scale on open water. Lengths are
 * points (CSS px here); the colours are `--boat-*` in tokens.css.
 */
export const RACE = {
  /** One scale for every boat, so an eight is longer than a four and a four than a double. */
  pointsPerMetre: 22,
  /** The crewing screen draws every boat larger, so an eight's seats are a finger apart. */
  crewPointsPerMetre: 34,
  /** The scale the crew figures and line widths are drawn at, in points per metre. */
  figureScaleBase: 24,
  /** Crewing: the flip button this far sternwards of its seat's rigger pin, in metres. */
  flipButtonBack: 0.55,
  /** Hulls are drawn this much wider than true so a crew fits inside them. */
  beamExaggeration: 1.7,
  /** Water left of the stern and right of the bow. */
  margin: 14,
  corner: 14,
  /** Water above the highest blade. */
  topWater: 12,
  /** The oar's angle from straight out at the catch, swept towards the bow (degrees). */
  catchAngle: 55,
  /** The rigger pin's least distance out from the centre line (metres), and its distance beyond the hull's side. */
  pinOut: 0.8,
  pinPastHull: 7,
  gridEvery: 80,
  gridStart: 40,
  buoyEvery: 9,
  buoyRadius: 1.6,
  buoyInset: 4,
  /** Every this many buoys, one is yellow. */
  buoyMarker: 5,
  wakeLength: 22,
  wakeSpread: 5,
  wakeLine: 1.2,
  hullLine: 1,
  seamLine: 0.7,
  breakwaterLine: 1.1,
  oarLine: 1.8,
  riggerLine: 1.4,
  pinRadius: 1.8,
  bowBall: 2,
  bladeEdgeLine: 0.6,
  puddleWidth: 9,
  puddleHeight: 4,
  bodyWidth: 5,
  bodyLength: 6.6,
  headRadius: 3.7,
  shoulderSpread: 5.2,
  legSpread: 2.6,
  legLine: 2.3,
  armLine: 2.2,
  figureEdge: 0.6,
  ringRadius: 12,
  ringLine: 2,
  /** Athlete tags: up to three rows under the boat, with a leader line up to the rower. */
  tagHeight: 16,
  tagRowStep: 24,
  tagBlock: 15,
  tagPadding: 4.5,
  tagCorner: 3,
  tagMarkFont: 10,
  tagNameFont: 9.5,
  tagTracking: 0.6,
  tagGap: 6,
  tagBottomWater: 12,
  leaderLine: 1,
  /** Crewing: the mark on a seat whose rower hasn't answered (?) or can't come (✕), out from the rower's middle. */
  seatMarkRadius: 7,
  seatMarkFont: 10,
  seatMarkOut: 12,
} as const;

/** An athlete tag's sizes: as on the phone, and larger when crewing (decision 130), where each shows the 2k too. */
export const TAG_SIZES = {
  normal: { height: RACE.tagHeight, step: RACE.tagRowStep, block: RACE.tagBlock, mark: RACE.tagMarkFont, name: RACE.tagNameFont },
  crewing: { height: 20, step: 27, block: 18, mark: 11, name: 11 },
} as const;
export type TagSize = (typeof TAG_SIZES)[keyof typeof TAG_SIZES];

/** Port of the Rowers page's chart sizes (Tokens.Coaching, Tokens.Size): the effort chart is drawn in these units and
 *  scales to its card. The colours and type are classes in tokens.css. */
export const EFFORT_CHART = {
  width: 600,
  height: 200,
  /** The plot's edges: room left for the 0-10 labels, and below for the weeks. */
  left: 30,
  right: 586,
  top: 12,
  bottom: 164,
  /** Effort is rated 1-10; the chart runs from 0 so the lowest rating still sits off the floor. */
  max: 10,
  gridStep: 2,
  line: 3,
  dot: 3.5,
  dotLatest: 5,
  /** A dot's tap target is this many times its drawn size. */
  hitScale: 2.6,
  /** Every this many weeks back from this one gets a label, so none run together. */
  labelEvery: 3,
  weeklyDash: [4, 5],
  gridDash: [3, 5],
  chosenDash: [3, 4],
  averageLine: 1.5,
  gridLine: 1,
  labelOffset: 8,
  axisLabelDrop: 20,
  /** The average's label sits under the line when it's high, so it doesn't run into the "10". */
  averageLabelBelowAbove: 7,
  averageLabelGap: 6,
} as const;

/** The PB history chart's units (PBHistoryView: a 3 pt line, 10 pt dots and 14 pt for the chosen one, five dashed lines). */
export const PB_CHART = {
  width: 600,
  height: 260,
  left: 64,
  right: 586,
  top: 12,
  bottom: 224,
  line: 3,
  dot: 5,
  dotLatest: 7,
  hitScale: 2.2,
  gridLine: 1,
  gridDash: [3, 5],
  chosenDash: [3, 4],
  labelOffset: 8,
  axisLabelDrop: 20,
} as const;

/** Compare's chart (one dot per rower), drawn in these units and scaled to its card. Colours are classes in tokens.css. */
export const COMPARE_CHART = {
  width: 1200,
  height: 400,
  left: 56,
  right: 1180,
  top: 16,
  bottom: 352,
  /** A dot this close to the right edge has its name on its left, so the name isn't cut off. */
  nameFlip: 120,
  /** Dots stay inside this share of the plot from each edge (the board's 3-97%), clear of the corner names. */
  band: 0.03,
  /** Each axis runs this share past its highest and lowest value. */
  domainPad: 0.08,
  /** On screen, whatever the chart's size: every dot's tap target (px across) and the chart text (px). */
  hitPx: 44,
  fontPx: 13,
  dot: 6,
  dotTicked: 8,
  ring: 2,
  nameGap: 10,
  cornerInset: 10,
  labelOffset: 8,
  axisLabelDrop: 34,
  gridLine: 1,
  gridDash: [4, 4],
} as const;

/** Compare's Over time chart: the ticked rowers' predicted 2k across the period, one line each, names at the line ends. */
export const OVER_TIME_CHART = {
  width: 1200,
  height: 320,
  left: 64,
  /** Room right of the last day for the names at the ends of the lines. */
  right: 1040,
  top: 16,
  bottom: 276,
  line: 2.5,
  dot: 4,
  nameGap: 10,
  /** Names closer than this (vertically) are pushed apart so none sit on another. */
  nameSpacing: 16,
  labelOffset: 8,
  axisLabelDrop: 24,
  gridLine: 1,
  gridDash: [3, 5],
  /** Horizontal grid lines. */
  gridLines: 4,
  /** The time axis runs this share past the fastest and slowest prediction, and at least this many seconds either side
   *  when all are the same. */
  pad: 0.1,
  minSpanSeconds: 5,
  /** On screen, whatever the chart's size: each point's tap target (px across) and the chart text (px). */
  hitPx: 44,
  fontPx: 13,
} as const;

/** Compare's predictions: one each this many days through the period (plus its last day). */
export const PREDICTION_STEP_DAYS = 7;

/** Window widths (px) at which the list + panel frame changes; the stylesheet's media queries mirror them (decision 125). */
export const PANEL_STACK_PX = 1200;
export const PANEL_OVERLAY_PX = 900;
