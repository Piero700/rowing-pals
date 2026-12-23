/* The iPhone app's DesignSystem/Tokens.swift, dark and light. Every colour, size and type style in a screen comes from here. */

const dark = {
  brand: "#91B8FF", records: "#C6ADFF", rank: "#EFC37C", success: "#78D7AC", verified: "#91B8FF", error: "#FF766F",
  brandSoft: "rgba(145,184,255,0.14)", recordsSoft: "rgba(198,173,255,0.12)", rankSoft: "rgba(239,195,124,0.12)",
  successSoft: "rgba(120,215,172,0.12)", errorSoft: "rgba(255,118,111,0.14)",
  ground: "#101114", card: "#1B1C21", raised: "#292C34", line: "#464A56", cardEdge: "rgba(70,74,86,0.7)",
  ink: "#F7F8FC", inkSecondary: "#BBC0CE", inkFaint: "#A3ABBA", onBrand: "#09090B",
  glassFill: "rgba(58,62,74,0.42)", glassFillStrong: "rgba(92,98,114,0.55)", glassEdge: "rgba(255,255,255,0.16)",
  glassHighlight: "rgba(255,255,255,0.28)", glassLowlight: "rgba(0,0,0,0.22)", glassShadow: "rgba(0,0,0,0.22)",
  seniorMen: "#F59E5B", seniorWomen: "#A6E06A", noviceMen: "#4FC8D6", noviceWomen: "#F38BB8",
  scrim: "rgba(0,0,0,0.62)", onPhoto: "#FFFFFF", onPhotoFaint: "rgba(255,255,255,0.45)", photoGlass: "rgba(20,21,26,0.55)", photoGround: "#000000", photoScrim: "rgba(16,17,20,0.55)",
};

export type Colours = typeof dark;

const light: Colours = {
  brand: "#214FA3", records: "#67409B", rank: "#84500B", success: "#176A4A", verified: "#214FA3", error: "#C93C36",
  brandSoft: "rgba(33,79,163,0.12)", recordsSoft: "rgba(103,64,155,0.10)", rankSoft: "rgba(132,80,11,0.10)",
  successSoft: "rgba(23,106,74,0.10)", errorSoft: "rgba(201,60,54,0.10)",
  ground: "#EDF0F5", card: "#FFFFFF", raised: "#DCE2EC", line: "#949EAE", cardEdge: "#A8B1BF",
  ink: "#111723", inkSecondary: "#3E4C61", inkFaint: "#4E5C70", onBrand: "#FFFFFF",
  glassFill: "rgba(255,255,255,0.52)", glassFillStrong: "rgba(255,255,255,0.92)", glassEdge: "rgba(40,55,85,0.16)",
  glassHighlight: "rgba(255,255,255,0.95)", glassLowlight: "rgba(30,45,75,0.08)", glassShadow: "rgba(25,40,70,0.12)",
  seniorMen: "#A85413", seniorWomen: "#4D7A12", noviceMen: "#0E7C88", noviceWomen: "#B0306A",
  scrim: "rgba(0,0,0,0.45)", onPhoto: "#FFFFFF", onPhotoFaint: "rgba(255,255,255,0.45)", photoGlass: "rgba(20,21,26,0.55)", photoGround: "#000000", photoScrim: "rgba(237,240,245,0.72)",
};

/** A boat drawn on open water, the same colours as the iPhone and the websites. */
const boatDark = {
  water: "#0D2A45", grid: "rgba(255,255,255,0.05)", buoy: "rgba(255,255,255,0.45)", buoyMark: "#F0B429", wake: "rgba(255,255,255,0.22)", puddle: "rgba(255,255,255,0.12)",
  shell: "#E3E7EE", sheen: "#F7F9FC", hullEdge: "rgba(0,0,0,0.55)", cockpit: "rgba(4,14,26,0.42)", rigger: "#AEB6C3", oar: "#D7DCE4", blade: "#F7F8FC", bladeEdge: "rgba(0,0,0,0.6)",
  kit: "#7F8EA5", cap: "#F3F5F8", legs: "#262D3A", tag: "rgba(3,10,20,0.82)", tagBlock: "#F7F8FC", tagBlockInk: "#09090B", tagInk: "#F7F8FC", leader: "rgba(255,255,255,0.24)", inkOnMine: "#09090B",
};
export type BoatColours = typeof boatDark;
const boatLight: BoatColours = {
  water: "#174A78", grid: "rgba(255,255,255,0.07)", buoy: "rgba(255,255,255,0.55)", buoyMark: "#F0B429", wake: "rgba(255,255,255,0.28)", puddle: "rgba(255,255,255,0.16)",
  shell: "#F4F6F9", sheen: "#FFFFFF", hullEdge: "rgba(9,24,40,0.55)", cockpit: "rgba(9,24,40,0.3)", rigger: "#C9D0DA", oar: "#E8ECF1", blade: "#FFFFFF", bladeEdge: "rgba(9,24,40,0.6)",
  kit: "#6F7F96", cap: "#FFFFFF", legs: "#2D3748", tag: "rgba(9,24,40,0.78)", tagBlock: "#FFFFFF", tagBlockInk: "#111723", tagInk: "#FFFFFF", leader: "rgba(255,255,255,0.28)", inkOnMine: "#FFFFFF",
};
export const boatPalettes = { dark: boatDark, light: boatLight };

export const palettes = { dark, light };

export const radius = {
  card: 12, input: 10, button: 12, photo: 12, photoInset: 8, segmentTrack: 10, segment: 8, comment: 14, composer: 20,
  tag: 5, panel: 10, feedCard: 18, feedInner: 15, feedInset: 12, chip: 6, full: 999,
};

export const space = {
  hair: 2, caption: 4, chip: 6, tight: 8, gap: 10, loose: 12, card: 14, screen: 16, section: 20, page: 22, group: 24, tabBottom: 98,
};

export const size = {
  tap: 44, row: 44, listRow: 56, primaryButton: 46, input: 44, control: 40, iconButton: 42, segment: 34, tabBar: 62,
  tabSide: 28, tabSideNoLog: 52, tabBottom: 22, tabGap: 8, header: 61, avatar: 40, avatarSmall: 30, avatarLarge: 72,
  sendButton: 38, composer: 50, rowIcon: 36, shutter: 74, shutterDot: 58, hairline: 0.5, repNumber: 28,
  dateBlockWidth: 44, dateBlockHeight: 48, testTile: 100, bar: 6, chart: 120, thumb: 64, formMax: 600, dot: 6, hero: 420, heroSelfieWidth: 86, heroSelfieHeight: 116, reaction: 52,
  shutterRing: 6, shutterEdge: 2, cameraButton: 48, segmentThumb: 64, segmentThumbWidth: 48, galleryThumb: 84, removeDot: 24, box: 54, toggleRow: 66, caption: 82, repColumn: 20, stripBar: 3, rankRow: 72, rankColumn: 24, rankBar: 3, boardAvatar: 32, groupBest: 150,
};

/** The profile: its picture, tiles and charts, and the Season Wrapped pages (drawn at one size, then fitted to the phone). */
export const profile = {
  avatar: 76, avatarBadge: 26, badgeRing: 2, statRule: 30, tile: 90, volumeChart: 156, axis: 34, barRadius: 5, barGap: 4, pastBar: 0.65, shownRing: 1.5, gridRadius: 4, todayRing: 2, ahead: 0.22, legend: 10,
  gridAcross: 3, gridGap: 4, photo: 12, pbChart: 220, pbLine: 3, pbDot: 5, pbDotShown: 7, thumb: 30, track: 34, wrappedWidth: 360, wrappedHeight: 640, sharedWidth: 1080, sharedHeight: 1920,
};

/** The first-run tour: how far the clear hole reaches past what a card points at, and the gap to the card. */
export const tour = { inset: 4, gap: 12, waitMs: 700 };

/** The rower's month with one week opened. */
export const month = {
  week: 44, weekRadius: 10, dayRadius: 8, number: 30, dotRow: 9, dot: 5, dotGap: 3, chip: 36, chipGap: 4, chipIcon: 12, chipMark: 11, foot: 8,
  otherMonth: 0.4, past: 0.7, pastDot: 0.45, ring: 7, ringLine: 1.2, todayRing: 1.5, timeColumn: 44, answer: 150, iconTile: 44, arrow: 34,
};

/** The camera shows the shape the photo is saved in, 3:4 upright; the small picture is this share of it. */
export const camera = { aspect: 3 / 4, insetShare: 0.27 };

export const icon = { badge: 11, chip: 14, small: 16, detail: 18, regular: 20, large: 24, feature: 26 };
/** Small icons are drawn a little heavier, as on the iPhone. */
export const iconStroke = (px: number) => (px <= icon.small ? 2.2 : 1.9);

export const motion = { press: 0.96, thumb: { damping: 20, stiffness: 260, mass: 0.7 }, bar: 300 };

type Style = { fontSize: number; lineHeight: number; fontWeight: "400" | "500" | "600" | "700"; letterSpacing?: number; textTransform?: "uppercase" };
const style = (fontSize: number, lineHeight: number, fontWeight: Style["fontWeight"], caps = false): Style =>
  caps ? { fontSize, lineHeight, fontWeight, letterSpacing: fontSize * 0.02, textTransform: "uppercase" } : { fontSize, lineHeight, fontWeight };

export const type = {
  wrappedNumber: style(56, 62, "700"),
  figure: style(22, 27, "600"),
  bigResult: style(34, 41, "700"),
  title: style(32, 39, "700"),
  groupBest: style(27, 33, "700"),
  name: style(21, 26, "700"),
  heading: style(17, 22, "600"),
  body: style(17, 22, "400"),
  row: style(15, 20, "600"),
  detail: style(15, 20, "400"),
  meta: style(13, 18, "400"),
  metaStrong: style(13, 18, "600"),
  section: style(13, 18, "500", true),
  label: style(12, 16, "400"),
  labelStrong: style(12, 16, "600"),
  nav: style(11, 14, "600"),
  note: style(11, 14, "500"),
  tag: style(11, 14, "600", true),
};
export type TypeName = keyof typeof type;
