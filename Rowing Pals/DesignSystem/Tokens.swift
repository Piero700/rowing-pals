//
//  Tokens.swift
//  Rowing Pals
//

import SwiftUI

// MARK: - Colour

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }

    /// A colour that resolves differently in light and dark mode, independent of the asset catalog.
    init(light: Color, dark: Color) {
        self.init(UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(dark) : UIColor(light)
        })
    }
}

/// Redesigned 2026-09-17 — see docs/design/rowing-pals-redesign-handoff-v2.md §1 for the source
/// values and the "blue actions, lilac records, amber rank, green success" role statement this
/// mirrors exactly. Replaces the original 3-colour cyan/gold/coral set.
enum Tokens {

    /// Four accent roles, each with exactly one job. Never use one of these outside the role
    /// named here — see the handoff doc if a new use case doesn't obviously fit one of them.
    /// Who's available by group (decision 123): the week grid and the COX pill.
    enum Availability {
        /// The rower's name column in the week grid.
        static let nameColumn: CGFloat = 96
        /// A practice heading ("Mon" over "AM"), a rower's row and the "Can come" row.
        static let headingHeight: CGFloat = 36
        static let rowHeight: CGFloat = 40
        static let footHeight: CGFloat = 32
        /// Past this many practices the ticks scroll sideways, each column this wide.
        static let maxFittedColumns = 9
        static let scrolledColumn: CGFloat = 30
        static let groupDot: CGFloat = 12
        static let coxPillHeight: CGFloat = 20
    }

    /// Who's available groups (decision 123): one colour each, used only to mark the group.
    enum Group {
        static let seniorMen = Color(light: Color(hex: 0xA85413), dark: Color(hex: 0xF59E5B))
        static let seniorWomen = Color(light: Color(hex: 0x4D7A12), dark: Color(hex: 0xA6E06A))
        static let noviceMen = Color(light: Color(hex: 0x0E7C88), dark: Color(hex: 0x4FC8D6))
        static let noviceWomen = Color(light: Color(hex: 0xB0306A), dark: Color(hex: 0xF38BB8))
    }

    enum Accent {
        /// Interactive elements, the active tab, links, the Log/Post button.
        static let brand = Color(light: Color(hex: 0x214FA3), dark: Color(hex: 0x91B8FF))
        /// Personal bests and other "records" — PB values and badges, avatars, the rank-hero
        /// card. Broader than the old `pb` role (which was PB text + podium ranks only) to match
        /// the redesign's actual usage; podium/leaderboard-rank colouring specifically may move
        /// to `rank` when Rankings is rebuilt (phase H) — not yet reconciled at the token level.
        static let records = Color(light: Color(hex: 0x67409B), dark: Color(hex: 0xC6ADFF))
        /// Rank prominence — the #1 leaderboard row and the "↑ 2 places" movement indicator.
        /// Nothing else.
        static let rank = Color(light: Color(hex: 0x84500B), dark: Color(hex: 0xEFC37C))
        /// Success confirmation and "on" toggle states. Nothing else.
        static let success = Color(light: Color(hex: 0x176A4A), dark: Color(hex: 0x78D7AC))
        /// The verified-club tag beside a club's name (decision 98). Nothing else. Brand blue's
        /// value, the colour people expect a verified mark in, kept as its own role so the tag can
        /// change without touching what's interactive.
        static let verified = Color(light: Color(hex: 0x214FA3), dark: Color(hex: 0x91B8FF))

        /// Tinted backgrounds for each role above — real per-theme alpha values from the
        /// prototype's `--brandSoft`/`--accentSoft`/`--goldSoft`/`--goodSoft`, not a flat
        /// `.opacity()` multiply (the light and dark alphas differ, e.g. brandSoft is 14% in
        /// dark but 12% in light — a plain `.opacity()` call would get that wrong).
        static let brandSoft = Color(light: Color(hex: 0x214FA3, opacity: 0.12), dark: Color(hex: 0x91B8FF, opacity: 0.14))
        static let recordsSoft = Color(light: Color(hex: 0x67409B, opacity: 0.10), dark: Color(hex: 0xC6ADFF, opacity: 0.12))
        static let rankSoft = Color(light: Color(hex: 0x84500B, opacity: 0.10), dark: Color(hex: 0xEFC37C, opacity: 0.12))
        static let successSoft = Color(light: Color(hex: 0x176A4A, opacity: 0.10), dark: Color(hex: 0x78D7AC, opacity: 0.12))
        /// A Late square in a rower's attendance strip: success mixed 45% into `Surface.raised`
        /// (CoachRower; Present is `success`, Absent `System.error`, Excused `Surface.raised`).
        static let successMuted = Color(light: Color(hex: 0x83ACA3), dark: Color(hex: 0x4D796A))
    }

    /// Semantic system colour — not one of the four celebratory accent roles above. Used for
    /// error and destructive text/controls throughout the app (this absorbs what the old
    /// `Accent.live` coral was doing everywhere except the capture screen's actual countdown,
    /// which the redesign removes outright — see CaptureView.swift, phase F).
    enum System {
        static let error = Color(light: Color(hex: 0xC93C36), dark: Color(hex: 0xFF766F))
        /// The area under a chart line drawn in `error` (elevated effort), as `brandSoft` is for brand.
        static let errorSoft = Color(light: Color(hex: 0xC93C36, opacity: 0.10), dark: Color(hex: 0xFF766F, opacity: 0.14))
    }

    /// Ground colour — the screen/card base, not the outer page background the web prototype
    /// also has (native screens have no "outer page" to distinguish).
    enum Base {
        static let dark = Color(hex: 0x101114)
        static let light = Color(hex: 0xEDF0F5)
        static let ground = Color(light: light, dark: dark)
        /// The ground laid over a photo so text on it stays readable in both modes (Season Wrapped's
        /// pages, user 2026-11-03; 5 points lighter in dark mode the same day so more of the photo shows).
        static let photoScrim = Color(light: Color(hex: 0xEDF0F5, opacity: 0.66), dark: Color(hex: 0x101114, opacity: 0.55))
        /// How much more contrast a photo under the light-mode scrim gets, so the pale ground doesn't
        /// wash it out (user, 2026-11-03). Dark mode leaves the photo as it is.
        static let photoContrastLight: Double = 1.35
        /// v3 `bg` — the outer background behind full-screen covers and sheets.
        static let outer = Color(light: Color(hex: 0xDFE3EB), dark: Color(hex: 0x09090B))
    }

    /// Surface levels above `Base` — new in the redesign. Previously the app only had `Base`
    /// plus ad hoc `.glassSurface()`; these give flat (non-glass) cards and rows a real,
    /// consistent two-step elevation instead of opacity-tinted ink.
    enum Surface {
        static let card = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0x1B1C21))
        static let raised = Color(light: Color(hex: 0xDCE2EC), dark: Color(hex: 0x292C34))
        static let line = Color(light: Color(hex: 0x949EAE), dark: Color(hex: 0x464A56))
        /// v3 `cardEdge` — the 1 pt border around cards.
        static let cardEdge = Color(light: Color(hex: 0xA8B1BF), dark: Color(hex: 0x464A56, opacity: 0.7))
    }

    /// Primary, secondary and tertiary text — three real, hand-tuned values now (matching the
    /// redesign), not `secondary` computed as `primary.opacity(0.6)` the way it was before.
    enum Ink {
        static let primary = Color(light: Color(hex: 0x111723), dark: Color(hex: 0xF7F8FC))
        static let secondary = Color(light: Color(hex: 0x3E4C61), dark: Color(hex: 0xBBC0CE))
        static let faint = Color(light: Color(hex: 0x4E5C70), dark: Color(hex: 0xA3ABBA))
        /// v3 `onBrand` — text and icons on a brand-filled (primary) button.
        static let onBrand = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0x09090B))
    }

    /// The v3 liquid-glass layer (docs/design/rowing-pals-v3-spec.md §Liquid glass): segmented
    /// controls, the bottom nav, the Log button, header icon buttons, secondary buttons, pills.
    /// Applied by `glassSurface(_:)` — never assembled by hand in a view.
    enum Glass {
        static let fill = Color(light: Color(hex: 0xFFFFFF, opacity: 0.52), dark: Color(hex: 0x3A3E4A, opacity: 0.42))
        /// The selected thumb of a segmented control or tab.
        static let fillStrong = Color(light: Color(hex: 0xFFFFFF, opacity: 0.92), dark: Color(hex: 0x5C6272, opacity: 0.55))
        static let edge = Color(light: Color(hex: 0x283755, opacity: 0.16), dark: Color(hex: 0xFFFFFF, opacity: 0.16))
        /// Inner top highlight — the specular rim.
        static let highlight = Color(light: Color(hex: 0xFFFFFF, opacity: 0.95), dark: Color(hex: 0xFFFFFF, opacity: 0.28))
        /// Inner bottom shade — the darkened edge.
        static let lowlight = Color(light: Color(hex: 0x1E2D4B, opacity: 0.08), dark: Color(hex: 0x000000, opacity: 0.22))
        static let shadow = Color(light: Color(hex: 0x192846, opacity: 0.12), dark: Color(hex: 0x000000, opacity: 0.22))
        static let shadowRadius: CGFloat = 11
        static let shadowY: CGFloat = 7
    }

    /// v3 corner radii. Interactive controls (buttons, pills, segmented, nav) use a `Capsule`.
    enum Radius {
        /// Grouped rows (decision 97, app-wide 2026-11-05): small corners, not bubbles.
        static let card: CGFloat = 12
        /// Inputs, club rows, split rows, PB tiles.
        static let input: CGFloat = 10
        static let estimate: CGFloat = 12
        static let photo: CGFloat = 12
        static let iconChoice: CGFloat = 10
        /// One comment's bubble (workout screen and the comments thread).
        static let comment: CGFloat = 14
        /// The floating "Say something…" composer.
        static let composer: CGFloat = 20
        /// An inset panel inside a card (PB history's selected result).
        static let panel: CGFloat = 10
        static let workoutLink: CGFloat = 10
        static let photoInset: CGFloat = 8
        static let select: CGFloat = 8
        static let crest: CGFloat = 10
        /// Buttons: rounded rectangles, not capsules.
        static let button: CGFloat = 12
        /// Segmented controls: the track and the chosen segment.
        static let segmentTrack: CGFloat = 10
        static let segment: CGFloat = 8
    }

    /// v3 spacing.
    /// v4 spacing: an 8-point grid (4, 8, 12, 16, 20…).
    enum Spacing {
        static let screen: CGFloat = 16
        static let headerHorizontal: CGFloat = 16
        static let card: CGFloat = 14
        static let tight: CGFloat = 8
        /// Between a strip of photos and its caption.
        static let caption: CGFloat = 4
        /// Room either side of a segment's label, so a long one ("Stroke side") shrinks a little
        /// rather than touching the capsule.
        static let segmentInset: CGFloat = 8
        static let gap: CGFloat = 10
        static let loose: CGFloat = 12
        static let sectionTop: CGFloat = 20
        static let sectionBottom: CGFloat = 8
        /// Above each grouped card in Settings, and above the version line.
        static let group: CGFloat = 24
        /// Bottom inset on tab screens so content clears the floating nav.
        static let tabScrollBottom: CGFloat = 98
        /// Between a club's name and its verified tag.
        static let verifiedGap: CGFloat = 4
        /// Between a turns piece's rower name and its up-down chevron.
        static let turnOwnerGap: CGFloat = 4
        /// Between a turns piece's "distance · time" line and its split under it.
        static let turnLineGap: CGFloat = 1
        /// Between two lines of one label (a name and the line under it).
        static let line: CGFloat = 2
        /// Between chips in a row.
        static let chip: CGFloat = 6
    }

    /// v3 component sizes.
    enum Size {
        /// Height of a photo thumbnail on a Review piece; several sit side by side at 3:4 width.
        static let segmentThumb: CGFloat = 64
        /// Width over height of a thumbnail when a piece has several photos.
        static let segmentThumbRatio: CGFloat = 0.75
        /// A thumbnail in the environment photos on Review.
        static let galleryThumb: CGFloat = 84
        /// Thumbnails are decoded at this many pixels per point, so they stay sharp on any screen.
        static let thumbPixelScale: CGFloat = 3
        /// A full-width thumbnail is up to about twice as wide as it is tall, so it is decoded larger.
        static let fullWidthThumbFactor: CGFloat = 2
        /// How far the full-screen photo viewer lets a pinch zoom in.
        static let photoMaxZoom: CGFloat = 4
        /// What a double tap zooms the full-screen photo viewer to.
        static let photoDoubleTapZoom: CGFloat = 2
        /// Nothing tappable is smaller than this, in either direction.
        static let minTap: CGFloat = 44
        /// The red Delete revealed by a short swipe on a card (decision 60), as wide as iOS's.
        static let swipeAction: CGFloat = 88
        /// How far in from the left edge a swipe back may start (decision 61), the same on every
        /// screen: a full-screen area's root (`edgeSwipeToDismiss()`) and every pushed screen.
        static let swipeBackEdge: CGFloat = 24
        static let primaryButton: CGFloat = 46
        static let secondaryButton: CGFloat = 44
        static let input: CGFloat = 44
        static let navHeight: CGFloat = 55
        /// The floating tab bar's pill and its + / Log button (user 2026-10-17: a little taller than
        /// the v4 55 pt now the bar holds four tabs).
        static let tabBarHeight: CGFloat = 62
        /// The floating bar sits 28 pt in from each side (user 2026-10-17: wider than v4's 44 pt for
        /// four tabs), 22 pt up, 8 pt from the + / Log button.
        static let navSideInset: CGFloat = 28
        static let navBottomInset: CGFloat = 22
        static let navGap: CGFloat = 8
        static let headerMinHeight: CGFloat = 61
        static let iconButton: CGFloat = 42
        /// v4 at 95% (2026-10-15): segmented controls, glass pills and text buttons draw 40 pt.
        static let control: CGFloat = 40
        /// A segment of a segmented control (decision 97): compact, still tappable across 44 pt with the track.
        static let segment: CGFloat = 34
        /// A tile in the Test results grid, and the "+ Add test" tile.
        static let testTile: CGFloat = 100
        /// The camera badge on your own profile picture (decision 29).
        static let avatarBadge: CGFloat = 26
        /// A comment's author picture.
        static let commentAvatar: CGFloat = 30
        /// The composer's height and its round send button.
        static let composer: CGFloat = 50
        static let sendButton: CGFloat = 38
        /// The share-workout image card, in points; rendered at 3× for a 1080 px-wide image.
        static let shareCardWidth: CGFloat = 360
        static let shareCardHeight: CGFloat = 450
        /// A Season Wrapped page (decision 92): story-shaped, 9:16, shared at 3× (1080 × 1920).
        static let wrappedCardWidth: CGFloat = 360
        static let wrappedCardHeight: CGFloat = 640
        /// A "Best in your group" card on Test results (decision 37).
        static let groupBestCard: CGFloat = 140
        /// A compact segmented control's segment (Settings' units), tappable across 44 pt.
        static let compactSegment: CGFloat = 34
        /// A settings row: with a description line, and without.
        static let row: CGFloat = 56
        static let rowCompact: CGFloat = 44
        /// The round icon at the start of Settings' Switch to coaching / rowing row (decision 67).
        static let rowIcon: CGFloat = 36
        /// An account's bar with no Log button sits 52 pt in from each side (CoachOnlyFeed,
        /// decision 34; widened with the bar, user 2026-10-17).
        static let navSideInsetNoLog: CGFloat = 52
        /// Coaching (docs/design/v4/Coach*.dc.html): a rower card's picture, one rower's page
        /// picture, the weekly-target bar, the volume chart, the zone-mix bar and its legend
        /// swatches, a flag chip, an onboarding choice card's tick.
        static let rowerCardAvatar: CGFloat = 40
        static let rowerPageAvatar: CGFloat = 72
        static let targetBar: CGFloat = 6
        static let volumeChart: CGFloat = 120
        /// The labelled effort chart (decision 59), sized like the PB progression chart's plot.
        static let effortChart: CGFloat = 200
        static let zoneBar: CGFloat = 14
        static let zoneSwatch: CGFloat = 10
        static let chip: CGFloat = 24
        static let checkmark: CGFloat = 22
        /// The round icon at the top of a notice sheet ("UEA Boat Club has coaches").
        static let noticeIcon: CGFloat = 56
        /// The profile picture at the top of Edit profile (SettingsProfile).
        static let editProfileAvatar: CGFloat = 84
        /// The Log screen's camera frame, width ÷ height: 3:4 upright, the shape the iPhone camera
        /// saves (decision 55), so the preview shows exactly the photo taken.
        static let cameraAspect: CGFloat = 3.0 / 4.0
        /// The front camera's inset, as a share of the frame's width; it keeps the same 3:4 shape.
        static let cameraInsetShare: CGFloat = 0.27
        /// The picture in a member's sheet (CoachMakeCoach).
        static let memberSheetAvatar: CGFloat = 56
        /// A round tick box in a squad's member list (CoachSquadEdit).
        static let checkbox: CGFloat = 28
    }

    /// The week / workout picture a coach shares to WhatsApp (decision 110), 1080 px wide at 3x.
    enum ShareWeek {
        static let width: CGFloat = Tokens.Size.shareCardWidth
        static let rowSpacing: CGFloat = 8
        static let rowPadding: CGFloat = 12
        /// The day / time column on the left of a row.
        static let dayColumn: CGFloat = 52
        static let margin: CGFloat = 16
        /// Between a title and the line under it.
        static let lineGap: CGFloat = 2
    }

    /// The Calendar (decision 68; docs/design/v4/RowerCalendar, CoachCalendar): a day's date
    /// block, the month grid's cells, the Available / Can't control and the availability bars.
    enum Schedule {
        static let dateBlockWidth: CGFloat = 44
        static let dateBlockHeight: CGFloat = 48
        static let dateBlockRadius: CGFloat = 10
        /// The start / end times beside a session.
        static let timeColumn: CGFloat = 44
        /// Available · Can't, beside a session or a day.
        static let answerControlWidth: CGFloat = 150
        /// A day in the month: its number's circle, the dots beneath, the whole cell.
        static let dayNumber: CGFloat = 32
        static let dayCell: CGFloat = 40
        static let dot: CGFloat = 4
        static let flag: CGFloat = 11
        /// Who's available at a glance: each session's bar.
        static let barHeight: CGFloat = 8
        static let glanceLabelWidth: CGFloat = 76
        static let glanceCountWidth: CGFloat = 64
        /// A small round icon in a calendar card (a race's flag, the availability card).
        static let iconTile: CGFloat = 44
        static let iconTileRadius: CGFloat = 10
        /// A rower's attendance strip: nine squares a row, 6 pt apart, 6 pt corners.
        static let markColumns = 9
        static let markGap: CGFloat = 6
        static let markRadius: CGFloat = 6
    }

    /// The rower's month with the week opened (decision 115; canvas RowerCalendar, idea 1): a closed
    /// week's height, the open week's day columns and the chips in them.
    enum RowerMonth {
        /// A closed week: the day numbers and their dots.
        static let weekHeight: CGFloat = 44
        static let weekRadius: CGFloat = 10
        static let weekGap: CGFloat = 2
        static let dayRadius: CGFloat = 8
        static let dayNumber: CGFloat = 30
        static let dotRow: CGFloat = 9
        static let dot: CGFloat = 5
        static let dotGap: CGFloat = 3
        /// A chip in the open week: its height, corners and the gap between chips.
        static let chipHeight: CGFloat = 36
        static let chipRadius: CGFloat = 6
        static let chipGap: CGFloat = 4
        static let chipInset: CGFloat = 2
        static let chipIcon: CGFloat = 12
        static let chipMark: CGFloat = 11
        /// Room under the open week's last chip.
        static let openWeekFoot: CGFloat = 8
        /// How faint the days of the months either side and past chips are.
        static let otherMonthOpacity: Double = 0.4
        static let pastOpacity: Double = 0.7
        static let pastDotOpacity: Double = 0.45
        /// The key under the month: its dots.
        static let keyDot: CGFloat = 6
        /// "Not answered": a hollow ring on a chip.
        static let openRing: CGFloat = 7
        static let openRingLine: CGFloat = 1.2
        /// Today's ring around its number.
        static let todayRing: CGFloat = 1.5
    }

    /// A boat drawn as a racing shell from above (CoachBoats, CoachBoatEdit, RowerBoat; decisions 67,
    /// 74): the small one on cards, the large one to crew it. All values from the canvas design.
    /// Icon sizes and line weight (decision 80), as the canvas draws its icons: 16 in pills and
    /// list rows, 18 beside details, 20 in buttons, headers and the tab bar, 24 for the Log plus.
    enum Icon {
        /// A lock beside a name.
        static let badge: CGFloat = 11
        /// Inside a chip (Water, a rower's flags).
        static let chip: CGFloat = 14
        static let small: CGFloat = 16
        static let detail: CGFloat = 18
        static let regular: CGFloat = 20
        static let large: CGFloat = 24
        /// The one icon on a notice card (who can see it, a private account).
        static let feature: CGFloat = 26
        /// The canvas's stroke on its 24 grid: 1.9, a little heavier at 16 and below so small
        /// icons don't look faint.
        static func stroke(for size: CGFloat) -> CGFloat { size <= small ? 2.2 : 1.9 }
        /// The verified tag's stroke on the 24 grid: heavier, so the small shield reads at a glance.
        static let verifiedStroke: CGFloat = 2.4
    }

    enum Boat {
        /// The ⇄ that moves an oar to the other side when crewing (custom rigging, decision 74).
        static let flipButton: CGFloat = 26
        /// A boat card on the Boats tab and a water session (decision 88).
        static let cardRadius: CGFloat = 12
        /// A name button under a seat when crewing, and its corners.
        static let seatButtonHeight: CGFloat = 48
        static let seatButtonRadius: CGFloat = 10
        static let selectedLineWidth: CGFloat = 2.2
        static let dash: [CGFloat] = [4, 3]
        /// The colour swatches when crewing, and the ring round the chosen one.
        static let swatch: CGFloat = 30
        static let swatchRing: CGFloat = 2.5
        /// A seat button's width when no two seats share a row (a single).
        static let crewSeatSpacing: CGFloat = 84
        /// The bar under a boat that scrolls, showing where you are along it.
        static let sidewaysBarHeight: CGFloat = 3

        /// Boats drawn top down like the World Rowing race graphics (decision 113, canvas board
        /// "Boats like the World Rowing race graphics · option A to scale"): every boat to scale on
        /// open water between buoy lines, the crew at the catch, athlete tags under the boat. Used on
        /// the Feed, the Boats tab, saved boats, a session's boats and, drawn larger, the crewing screen.
        enum Race {
            /// One scale for every boat, so an eight is longer than a four and a four than a double.
            static let pointsPerMetre: CGFloat = 22
            /// The crewing screen draws every boat larger, so an eight's seats are a finger apart
            /// and the seat buttons under them fit in two staggered rows.
            static let crewPointsPerMetre: CGFloat = 34
            /// The scale the crew figures and line widths are drawn at, in points per metre.
            static let figureScaleBase: CGFloat = 24
            /// Crewing: the seat buttons' two rows under the water, each tall enough for a name and a
            /// two-line note, and the gap above them and between buttons.
            static let crewButtonRow: CGFloat = 66
            static let crewButtonGap: CGFloat = 8
            /// Crewing: the line added to each seat button's row for the rower's predicted 2k (decision 118).
            static let crewTimeRow: CGFloat = 16
            /// Crewing: the ⇄ this far sternwards of its seat's rigger pin.
            static let flipButtonBack: CGFloat = 0.55
            /// Hulls are drawn this much wider than true so a crew fits inside them.
            static let beamExaggeration: CGFloat = 1.7
            /// Water left of the stern and right of the bow.
            static let margin: CGFloat = 14
            /// The panel's corners.
            static let corner: CGFloat = 14
            /// Water above the highest blade.
            static let topWater: CGFloat = 12
            /// The oar's angle from straight out at the catch, swept towards the bow (degrees).
            static let catchAngle: Double = 55
            /// The rigger pin's least distance out from the centre line, in metres.
            static let pinOut: CGFloat = 0.8
            /// The pin beyond the hull's side, in points.
            static let pinPastHull: CGFloat = 7
            /// Grid lines across the water, and the buoy lines along the top and bottom.
            static let gridEvery: CGFloat = 80
            static let gridStart: CGFloat = 40
            static let buoyEvery: CGFloat = 9
            static let buoyRadius: CGFloat = 1.6
            static let buoyInset: CGFloat = 4
            /// Every this many buoys, one is yellow.
            static let buoyMarker = 5
            /// The wake trailing the stern.
            static let wakeLength: CGFloat = 22
            static let wakeSpread: CGFloat = 5
            static let wakeLine: CGFloat = 1.2
            /// Line widths at the app's scale (they grow and shrink with the boat).
            static let hullLine: CGFloat = 1
            static let seamLine: CGFloat = 0.7
            static let breakwaterLine: CGFloat = 1.1
            static let oarLine: CGFloat = 1.8
            static let riggerLine: CGFloat = 1.4
            static let pinRadius: CGFloat = 1.8
            static let bowBall: CGFloat = 2
            static let bladeEdgeLine: CGFloat = 0.6
            static let puddleWidth: CGFloat = 9
            static let puddleHeight: CGFloat = 4
            /// A rower from above: shoulders over the knees, arms out to the handles, a cap on.
            static let bodyWidth: CGFloat = 5
            static let bodyLength: CGFloat = 6.6
            static let headRadius: CGFloat = 3.7
            static let shoulderSpread: CGFloat = 5.2
            static let legSpread: CGFloat = 2.6
            static let legLine: CGFloat = 2.3
            static let armLine: CGFloat = 2.2
            static let figureEdge: CGFloat = 0.6
            /// The ring round your own rower.
            static let ringRadius: CGFloat = 12
            static let ringLine: CGFloat = 2
            /// Athlete tags: up to three rows under the boat so they never touch, with a leader line
            /// up to the rower.
            static let tagHeight: CGFloat = 16
            static let tagRowStep: CGFloat = 24
            static let tagBlock: CGFloat = 15
            static let tagPadding: CGFloat = 4.5
            static let tagCorner: CGFloat = 3
            static let tagMarkFont: CGFloat = 10
            static let tagNameFont: CGFloat = 9.5
            static let tagTracking: CGFloat = 0.6
            static let tagGap: CGFloat = 6
            static let tagBottomWater: CGFloat = 12
            static let leaderLine: CGFloat = 1

            /// The race-graphic colours: deep water in dark, bright course water in light.
            static let water = Color(light: Color(hex: 0x174A78), dark: Color(hex: 0x0D2A45))
            static let grid = Color(light: Color(hex: 0xFFFFFF, opacity: 0.07), dark: Color(hex: 0xFFFFFF, opacity: 0.05))
            static let buoy = Color(light: Color(hex: 0xFFFFFF, opacity: 0.55), dark: Color(hex: 0xFFFFFF, opacity: 0.45))
            static let buoyMarkerColour = Color(hex: 0xF0B429)
            static let wake = Color(light: Color(hex: 0xFFFFFF, opacity: 0.28), dark: Color(hex: 0xFFFFFF, opacity: 0.22))
            static let puddle = Color(light: Color(hex: 0xFFFFFF, opacity: 0.16), dark: Color(hex: 0xFFFFFF, opacity: 0.12))
            static let shell = Color(light: Color(hex: 0xF4F6F9), dark: Color(hex: 0xE3E7EE))
            static let sheen = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0xF7F9FC))
            static let hullEdge = Color(light: Color(hex: 0x091828, opacity: 0.55), dark: Color(hex: 0x000000, opacity: 0.55))
            static let cockpit = Color(light: Color(hex: 0x091828, opacity: 0.30), dark: Color(hex: 0x040E1A, opacity: 0.42))
            static let rigger = Color(light: Color(hex: 0xC9D0DA), dark: Color(hex: 0xAEB6C3))
            static let oar = Color(light: Color(hex: 0xE8ECF1), dark: Color(hex: 0xD7DCE4))
            static let blade = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0xF7F8FC))
            static let bladeEdge = Color(light: Color(hex: 0x091828, opacity: 0.6), dark: Color(hex: 0x000000, opacity: 0.6))
            static let kit = Color(light: Color(hex: 0x6F7F96), dark: Color(hex: 0x7F8EA5))
            static let cap = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0xF3F5F8))
            static let legs = Color(light: Color(hex: 0x2D3748), dark: Color(hex: 0x262D3A))
            static let tag = Color(light: Color(hex: 0x091828, opacity: 0.78), dark: Color(hex: 0x030A14, opacity: 0.82))
            static let tagBlockColour = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0xF7F8FC))
            static let tagBlockInk = Color(light: Color(hex: 0x111723), dark: Color(hex: 0x09090B))
            static let tagInk = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0xF7F8FC))
            static let leader = Color(light: Color(hex: 0xFFFFFF, opacity: 0.28), dark: Color(hex: 0xFFFFFF, opacity: 0.24))
        }
    }

    /// Coaching's own radii and the zone-mix shades (docs/design/v4/CoachRower.dc.html).
    enum Coaching {
        /// The three stat cards over the Rowers list.
        static let statRadius: CGFloat = 12
        /// A volume bar: rounder on top than at its foot.
        static let barTopRadius: CGFloat = 8
        static let barFootRadius: CGFloat = 4
        static let swatchRadius: CGFloat = 3
        /// A post's square on one rower's page.
        static let postRadius: CGFloat = 12
        /// The brand colour's strength for UT2, UT1, AT, TR and AN, easiest first.
        static let zoneOpacities: [Double] = [1, 0.75, 0.55, 0.38, 0.24]
        /// A past week's volume bar, against this week's in brand.
        static let pastBarOpacity: Double = 0.22
        /// The tint behind a flag card and a red chip.
        static let flagCardTint: Double = 0.10
        static let flagChipTint: Double = 0.14
        static let effortLine: CGFloat = 3
        static let effortDot: CGFloat = 3.5
        static let effortDotLatest: CGFloat = 5
    }

    /// The coach notepad (decision 96; docs/design/v4/CoachNotepad.dc.html).
    /// The compact grouped-rows style (user, 2026-11-05; on setting a land session first, to spread
    /// through the app if liked): one card per group, rows divided by hairlines, labels left and
    /// values right, small corners instead of pills.
    /// The Feed page's corners (decision 101, user 2026-11-06): rounder than the rest of the app.
    /// Nothing outside the Feed page uses these; the tab bar keeps its own shape.
    enum Feed {
        /// Cards and post photos.
        static let card: CGFloat = 18
        /// Announcements, the boxes inside a card, score tiles, icon tiles.
        static let inner: CGFloat = 15
        /// The selfie inset on a post's photo.
        static let photoInset: CGFloat = 12
        /// The Following | Club switch: its track and the chosen segment.
        static let segmentTrack: CGFloat = 15
        static let segment: CGFloat = 12
        /// The rep table's "#" column; the other four share the rest.
        static let repNumberColumn: CGFloat = 28
    }

    /// The small grey word tags (ENTERED, EDITED), as the leaderboard's category tag.
    enum Tag {
        static let horizontalPadding: CGFloat = 4
        static let verticalPadding: CGFloat = 2
        static let cornerRadius: CGFloat = 5
        static let fillOpacity: Double = 0.1
    }

    /// Review session's rep splits (user, 2026-12-11): the collapsed row, and the table it opens.
    enum Review {
        /// The rep number's column, as on the post's rep table.
        static let repNumberColumn: CGFloat = 28
        /// Space between a rep row's fields.
        static let repFieldSpacing: CGFloat = 6
        /// Inside a rep field's box, each side: four fields share one row.
        static let repFieldPadding: CGFloat = 6
        /// The outline of a rep's field to check, its monitor row not adding up.
        static let repFieldHighlight: CGFloat = 2
    }

    enum Grouped {
        static let radius: CGFloat = 12
        static let rowHeight: CGFloat = 44
        static let rowPadding: CGFloat = 16
        /// Hairlines start where a row's text does.
        static let dividerInset: CGFloat = 16
        static let hairline: CGFloat = 0.5
        static let groupGap: CGFloat = 20
        static let headerGap: CGFloat = 6
        /// A typed value on the right of a row ("2000", "5:00").
        static let valueWidth: CGFloat = 88
        /// A short typed value ("28"), as in a rate range.
        static let shortValueWidth: CGFloat = 36
        /// The piece number at the left of a turns row ("12").
        static let pieceNumberWidth: CGFloat = 22
    }

    enum Notepad {
        /// The Scores table: the erg-number column, the names column, one rep's box.
        static let ergColumn: CGFloat = 22
        static let nameColumn: CGFloat = 92
        /// The most a name takes before it's cut short with "…"; the column is only as wide as the
        /// longest name needs, up to this.
        static let nameColumnMax: CGFloat = 150
        /// The least a name keeps when the reps need the room.
        static let nameColumnMin: CGFloat = 56
        /// The smallest a rep's box gets: four still fit on a phone beside the names (user,
        /// 2026-11-05); with room to spare the boxes share it.
        static let cellWidth: CGFloat = 56
        static let cellHeight: CGFloat = 44
        static let rowHeight: CGFloat = 50
        /// A row's content under its 1 pt line, so a row with its line is `rowHeight` tall.
        static let rowContentHeight: CGFloat = rowHeight - 1
        static let cellRadius: CGFloat = 12
        static let selectedBorder: CGFloat = 2
        /// The dot on a score that came from the rower's own post.
        static let postedDot: CGFloat = 5
        static let tableRadius: CGFloat = 12
        static let textMinLines = 3
        static let notesMinLines = 5
        /// The entry bar over the keyboard.
        static let entryRadius: CGFloat = 14
        static let rateFieldWidth: CGFloat = 88
        /// The camera button by each name in the Scores table (NP2), and the column it sits in.
        static let scanButton: CGFloat = 34
        static let scanColumn: CGFloat = 40
        /// Scan a monitor (CoachNotepadScan): the camera's finder, the frame drawn inside it (inset
        /// as a share of the finder's width and height), and the shutter.
        static let finderRadius: CGFloat = 14
        static let finderFrameRadius: CGFloat = 10
        static let finderFrameInsetX: CGFloat = 0.12
        static let finderFrameInsetY: CGFloat = 0.18
        static let finderFrameLine: CGFloat = 2
        static let finderFrameOpacity: Double = 0.75
        static let shutter: CGFloat = 74
        static let shutterDot: CGFloat = 58
        static let shutterRing: CGFloat = 4
        /// Summary | Every piece (CoachNotepadPieces): the Done, Avg/Best and Fade columns, and the
        /// tiles a name opens to, five to a row.
        static let summaryDoneColumn: CGFloat = 44
        static let summaryValueColumn: CGFloat = 58
        static let summaryFadeColumn: CGFloat = 44
        static let tileHeight: CGFloat = 44
        static let tilesPerRow = 5
        static let tileGap: CGFloat = 4
        /// A test (CoachNotepadTest): the Time, Split and Rate columns.
        static let testTimeColumn: CGFloat = 66
        static let testSplitColumn: CGFloat = 58
        static let testRateColumn: CGFloat = 34
        /// The pieces read so far: # · Time · Split · Metres · Rate.
        static let scanRowHeight: CGFloat = 40
        static let scanNumberColumn: CGFloat = 30
        static let scanValueColumn: CGFloat = 70
        static let scanRateColumn: CGFloat = 40
        static let bannerRadius: CGFloat = 12
        /// The Notebook (CoachNotebook, NP4): a value column (narrower when there are more than
        /// four), the names' least width, the page arrows and dots.
        static let notebookColumn: CGFloat = 62
        static let notebookColumnTight: CGFloat = 50
        static let notebookNameMin: CGFloat = 80
        static let pageArrow: CGFloat = 40
        static let pageDot: CGFloat = 7
        static let pageDotGap: CGFloat = 6
        /// A swipe this far sideways turns the page.
        static let pageSwipe: CGFloat = 60
        /// The rower's Feed card (RowerCoachScores): its icon and score tiles.
        static let scoresIcon: CGFloat = 40
        static let scoreTileRadius: CGFloat = 10
        static let scoreTilesPerRow = 3
    }

    /// The new-PB highlight (decision 12): a solid ring in the records colour with a soft glow.
    enum Celebration {
        static let lineWidth: CGFloat = 2.5
        static let blur: CGFloat = 14
    }

    /// The full-screen photo viewer: photos sit on solid black in both modes.
    enum PhotoViewer {
        static let ground = Color(hex: 0x000000)
        /// The ✕ and the page count, on the black ground.
        static let foreground = Color(hex: 0xFFFFFF)
        /// Behind the ✕, so it reads on a bright photo.
        static let closeFill = Color(hex: 0x000000, opacity: 0.6)
    }

    /// The dots on a photo that swipes between photos (feed card, post, full-screen viewer): one per
    /// photo, the one showing lit (user, 2026-12-13). White on a dark capsule, so they read on any photo.
    enum PageDots {
        static let on = Color(hex: 0xFFFFFF)
        static let off = Color(hex: 0xFFFFFF, opacity: 0.45)
        static let capsule = Color(hex: 0x000000, opacity: 0.35)
        static let dot: CGFloat = 6
        static let gap: CGFloat = 6
        static let horizontalPadding: CGFloat = 8
        static let verticalPadding: CGFloat = 4
        /// From the photo's bottom edge.
        static let bottomInset: CGFloat = 12
    }

    /// The first-run tour (decision 109): the dimmed screen around the control a card points at.
    enum Tour {
        /// Solid black at part opacity over the whole screen, a hole left round the control.
        static let scrim = Color(light: Color(hex: 0x000000, opacity: 0.45), dark: Color(hex: 0x000000, opacity: 0.62))
        /// How far the hole reaches past the control's own edge.
        static let cutoutInset: CGFloat = 4
        /// Between the card and the control it points at.
        static let cardGap: CGFloat = 12
        /// The card's widest beside the tab rail, where it stands to the rail's left.
        static let railCardMaxWidth: CGFloat = 320
    }

    /// Wide layouts for the unfolded iPhone Duo (decision 118): the breakpoint, pane widths and
    /// column counts every two-pane screen uses.
    enum Wide {
        /// A window at least this wide (pt) is wide.
        static let breakpoint: CGFloat = 700
        /// The tab rail: the floating tab bar stood upright in the window's right-hand safe-area strip
        /// (the unfolded Duo's unused space, user 2026-12-12). Its glass pill is this wide...
        static let railWidth: CGFloat = 68
        /// ...each tab in it this tall...
        static let railItemHeight: CGFloat = 56
        /// The rail stands in the right-hand strip only when the strip is at least this wide; the
        /// iPhone Duo's strip is 84 pt open and folded, a portrait iPhone has none (user 2026-12-12).
        static let railMinStrip: CGFloat = 76
        /// Below the last row of a scrolling screen when the bar is on the right, not at the bottom.
        static let scrollBottom: CGFloat = 40
        /// A single-column form or detail screen stops growing here and sits centred.
        static let formMaxWidth: CGFloat = 600
        /// Between two panes.
        static let paneGap: CGFloat = 12

        // Pane widths.
        static let listPaneWidth: CGFloat = 300
        static let narrowPaneWidth: CGFloat = 220
        /// The Workouts list: wide enough for the phone's workout card (its date on one line).
        static let workoutsListWidth: CGFloat = 300
        /// The Feed's list: the phone's own card fits whole at this width (an iPhone mini's, measured with
        /// a long name, a six-figure distance and a three-figure comment count).
        static let feedListWidth: CGFloat = 375
        /// The rower Calendar's list: a phone's width, so the phone's session row (times, title and
        /// Available · Can't beside them) fits as it is.
        static let rowerCalendarListWidth: CGFloat = 375
        /// Rankings' left column: wide enough for the phone's Volume / Test results / Challenges control.
        static let rankingsListWidth: CGFloat = 340
        /// The wide Profile's left column (identity, followers and the figures card): a phone's width,
        /// so the phone's own pieces sit in it unchanged.
        static let profileLeftWidth: CGFloat = 370

        /// The open post: the selfie inset on the photo.
        static let postSelfieWidth: CGFloat = 86
        static let postSelfieHeight: CGFloat = 116
        /// The open post puts its photos beside the numbers from this width (pt) up; narrower (the Feed's
        /// detail pane), it is the phone's page.
        static let postSideBySideMin: CGFloat = 640
        /// How much of the open post's width the photos take; the session's numbers and comments have the rest.
        static let postPhotoShare: CGFloat = 0.45

        /// The largest scale (points per metre) the crewing page draws the boat at when it fills the
        /// wide pane (the phone's is `Tokens.Boat.Race.crewPointsPerMetre`).
        static let crewPointsPerMetreMax: CGFloat = 45

        // Column counts.
        static let testTileColumns = 2
        /// Rankings → Challenges: the phone's cards this many across.
        static let challengeColumns = 2
        /// Volume's rank card in the narrow wide column: its total may shrink this far to stay on one line.
        static let heroNumberMinScale: CGFloat = 0.6
        /// A long leader's name on a stacked Best in your group card may shrink this far before it is cut.
        static let groupBestNameMinScale: CGFloat = 0.75
        /// The edge of the selected card in a list beside its detail pane.
        static let selectedEdge: CGFloat = 2

        /// The wide month draws the phone's day markers bigger: the number's circle, the dots under it
        /// and a race's flag, with the gap between them.
        static let calendarDayNumber: CGFloat = 44
        static let calendarDot: CGFloat = 6
        static let calendarFlag: CGFloat = 15
        static let calendarMarkerGap: CGFloat = 4
        /// The day number in the wide month: 20 pt, semibold on today and the chosen day.
        static let calendarDayFont = Typography.Style(size: 20, weight: .regular, trackingEm: 0, uppercase: false)
        static let calendarDayFontStrong = Typography.Style(size: 20, weight: .semibold, trackingEm: 0, uppercase: false)
        /// Today's ring round its number, and the heavier stroke the flag icon needs (as on the phone).
        static let calendarTodayRing: CGFloat = 2
        static let calendarFlagWeight: CGFloat = 2.6
        /// The chosen day's column beside the wide month: wide enough for "TOMORROW · WED 30 SEP", a gap and Add.
        static let calendarDayColumnWidth: CGFloat = 300
        /// The day's heading there shrinks this far, never cut off, if a longer one still doesn't fit.
        static let calendarHeadingMinScale: CGFloat = 0.8
    }

    /// v3 motion. Callers skip animation when Reduce Motion is on.
    enum Motion {
        /// Press feedback on every button.
        static let pressScale: CGFloat = 0.96
        /// The segmented thumb's slide — 0.32 s with a slight overshoot, like the design's
        /// cubic-bezier(.3, 1.4, .5, 1).
        static let thumb = Animation.spring(response: 0.32, dampingFraction: 0.72)
        /// A double tap zooming the photo viewer in or out.
        static let photoZoom = Animation.easeOut(duration: 0.2)
        /// Tapping the selected tab: its list glides back to the top.
        static let scrollToTop = Animation.easeOut(duration: 0.3)
        /// A rep card leaving Check your splits after Remove rep.
        static let removeRep = Animation.snappy
    }
}

// MARK: - Typography

enum Typography {

    struct Style {
        let size: CGFloat
        let weight: Font.Weight
        /// Tracking expressed as a fraction of point size, matching the brief's em units.
        let trackingEm: CGFloat
        let uppercase: Bool

        var font: Font { .system(size: size, weight: weight, design: .default) }
        var tracking: CGFloat { size * trackingEm }
    }

    // v4 type scale (docs/design/v4, 2026-10-05): Apple's iOS sizes (11, 12, 13, 15, 17, 20, 22,
    // 34) and weights (medium 500, semibold 600, bold 700), no tight tracking on numbers and
    // light tracking (0.02 em) on capitals. Set in SF Pro (decision 13).

    /// Large title on tab screens.
    static let largeTitle = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    static let onboardingTitle = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    /// Title on pushed screens, centred between the back button and the edge.
    static let navTitle = Style(size: 17, weight: .semibold, trackingEm: 0, uppercase: false)
    static let profileName = Style(size: 21, weight: .bold, trackingEm: 0, uppercase: false)
    /// Every big number (a workout's result, the review screen's total, the rank card's total,
    /// a PB) is the same 34 pt bold.
    static let bigResult = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    static let reviewResult = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    static let heroNumber = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    /// The one big number on a Season Wrapped page (decision 92).
    static let wrappedNumber = Style(size: 56, weight: .bold, trackingEm: 0, uppercase: false)
    static let bodyV3 = Style(size: 17, weight: .regular, trackingEm: 0, uppercase: false)
    static let name = Style(size: 15, weight: .semibold, trackingEm: 0, uppercase: false)
    /// The title of a settings row or switch row.
    static let rowTitle = Style(size: 15, weight: .semibold, trackingEm: 0, uppercase: false)
    static let meta = Style(size: 13, weight: .regular, trackingEm: 0, uppercase: false)
    static let sectionTitle = Style(size: 13, weight: .medium, trackingEm: 0.02, uppercase: true)
    static let overline = Style(size: 13, weight: .medium, trackingEm: 0.02, uppercase: true)
    static let metricLabel = Style(size: 13, weight: .medium, trackingEm: 0.02, uppercase: true)
    static let metricValue = Style(size: 17, weight: .semibold, trackingEm: 0, uppercase: false)
    /// A rank in a stats card ("#5"), v3 §08's rankings card.
    static let rankValue = Style(size: 17, weight: .semibold, trackingEm: 0, uppercase: false)
    /// The label under a rank or stat ("2k test").
    static let statLabel = Style(size: 12, weight: .regular, trackingEm: 0, uppercase: false)
    /// PB history's "Current personal best" figure (v3 §10).
    static let pbValue = Style(size: 32, weight: .bold, trackingEm: 0, uppercase: false)
    /// A card's own heading ("PB progression").
    static let cardTitle = Style(size: 17, weight: .semibold, trackingEm: 0, uppercase: false)
    /// Row text in a list card (PB history dates).
    static let detail = Style(size: 15, weight: .regular, trackingEm: 0, uppercase: false)
    /// The chosen result under the PB chart.
    static let selectedValue = Style(size: 21, weight: .bold, trackingEm: 0, uppercase: false)
    /// The small label over a form field ("Club name").
    static let fieldLabel = Style(size: 12, weight: .semibold, trackingEm: 0, uppercase: false)
    static let navLabel = Style(size: 11, weight: .semibold, trackingEm: 0, uppercase: false)
    static let segment = Style(size: 15, weight: .semibold, trackingEm: 0, uppercase: false)
    static let pill = Style(size: 13, weight: .semibold, trackingEm: 0, uppercase: false)
    /// The small capitals heading a prediction or estimate card ("2K · PREDICTED TODAY").
    static let cardOverline = Style(size: 11, weight: .medium, trackingEm: 0.02, uppercase: true)
    /// A rower's level beside their name on a test board ("SENIOR").
    static let tag = Style(size: 11, weight: .semibold, trackingEm: 0.02, uppercase: true)
    static let button = Style(size: 17, weight: .semibold, trackingEm: 0, uppercase: false)
    /// Coaching: a stat card's number (Rowers list), a 4-up stat on one rower's page, a flag
    /// or info chip.
    static let coachStat = Style(size: 21, weight: .bold, trackingEm: 0, uppercase: false)
    static let coachStatSmall = Style(size: 20, weight: .bold, trackingEm: 0, uppercase: false)
    static let chip = Style(size: 12, weight: .semibold, trackingEm: 0, uppercase: false)
    /// A session's start time (or "Race") on a chip in the rower's open week (decision 115).
    static let dayChip = Style(size: 11, weight: .semibold, trackingEm: 0, uppercase: false)
    /// "Rest" or "+1" under a day of the rower's open week.
    static let dayNote = Style(size: 11, weight: .medium, trackingEm: 0, uppercase: false)
    /// "TODAY'S WORKOUT" over a set workout (RowerFeedCoaching, RowerLogCoaching).
    static let kicker = Style(size: 12, weight: .medium, trackingEm: 0.02, uppercase: true)
    /// The time on a "Best in your group" card.
    static let groupBestValue = Style(size: 27, weight: .bold, trackingEm: 0, uppercase: false)
    /// The glyph in a small round button (the comment send arrow).
    static let buttonGlyph = Style(size: 15, weight: .bold, trackingEm: 0, uppercase: false)
    /// A comment: its author, its text and when it was written.
    static let commentAuthor = Style(size: 13, weight: .semibold, trackingEm: 0, uppercase: false)
    static let commentBody = Style(size: 13, weight: .regular, trackingEm: 0, uppercase: false)
    static let commentTime = Style(size: 12, weight: .regular, trackingEm: 0, uppercase: false)

    // Pre-v3 styles, still used by screens not yet rebuilt in step 3.

    /// Session totals, PB times. Large, tight tracking, tabular figures.
    static let displayNumeral = Style(size: 40, weight: .semibold, trackingEm: -0.02, uppercase: false)
    static let body = Style(size: 17, weight: .regular, trackingEm: 0, uppercase: false)
    static let bodySecondary = Style(size: 15, weight: .regular, trackingEm: 0, uppercase: false)
    /// Labels, badges, category chips.
    static let label = Style(size: 13, weight: .medium, trackingEm: 0.02, uppercase: true)
}

extension View {
    /// Applies a `Typography.Style`'s font, tracking and case.
    func textStyle(_ style: Typography.Style) -> some View {
        font(style.font)
            .tracking(style.tracking)
            .textCase(style.uppercase ? .uppercase : nil)
    }

    /// Every numeral the user reads must sit in a tabular column. Apply this to any
    /// Text that displays a number — splits, times, ranks, distances.
    func tabularNumerals() -> some View {
        monospacedDigit()
    }
}
