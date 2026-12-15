//
//  AvailabilityView.swift
//  Rowing Pals
//

import SwiftUI

/// Who's available (CoachAvailability; decision 68, by group since decision 123), from the
/// Calendar's header: This week · Next week, the week's ticks for each rower in four groups (open
/// and close each), every session at a glance, the chosen session's Available list by group, and
/// the races coming up.
struct AvailabilityView: View {
    @State private var viewModel = AvailabilityViewModel()
    @Environment(\.dismiss) private var dismiss
    @Environment(\.navigate) private var navigate

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)
    private static let rowShape = RoundedRectangle(cornerRadius: Tokens.Schedule.iconTileRadius, style: .continuous)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                PillSegmentedControl(options: ["This week", "Next week"], selection: Binding(
                    get: { viewModel.week.rawValue },
                    set: { viewModel.week = AvailabilityViewModel.Week(rawValue: $0) ?? .next }
                ))
                Text(viewModel.caption)
                    .textStyle(Typography.meta)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, 4)
                    .padding(.top, Tokens.Spacing.tight)

                if let error = viewModel.errorMessage {
                    Text(error)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .padding(.horizontal, 4)
                        .padding(.top, Tokens.Spacing.loose)
                }

                if !viewModel.hasLoaded {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 40)
                } else if viewModel.practices.isEmpty {
                    GuidedText("No practices this week yet.", hint: "Add them from the Calendar.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.horizontal, 4)
                        .padding(.top, Tokens.Spacing.loose)
                } else {
                    weekGroups
                    glance
                    if let practice = viewModel.selected {
                        selectedSession(practice)
                    }
                }
                races
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.top, 4)
            .padding(.bottom, 40)
            // Wide (decision 118): the same content in the capped, centred column.
            .readableColumn()
        }
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) { ScreenHeader(title: "Who’s available") { dismiss() } }
        .background(Tokens.Base.ground)
        .toolbar(.hidden, for: .navigationBar)
        .task { await viewModel.load() }
        .pullToRefresh { await viewModel.load() }
    }

    // MARK: - The week by group (decision 123)

    private var weekGroups: some View {
        let practices = viewModel.practices
        let labels = practices.map(viewModel.columnLabel)
        let spoken = practices.map(viewModel.glanceLabel)
        return ForEach(viewModel.weekGroups) { group in
            VStack(alignment: .leading, spacing: 0) {
                AvailabilityGroupHeader(group: group.group,
                                        trailing: "\(group.rows.count) rower\(group.rows.count == 1 ? "" : "s")",
                                        isOpen: !viewModel.closedWeekGroups.contains(group.group)) {
                    viewModel.toggleWeek(group.group)
                }
                AvailabilityWeekGroupCard(group: group, practices: practices, labels: labels, spoken: spoken,
                                          selectedId: viewModel.selected?.id,
                                          isOpen: !viewModel.closedWeekGroups.contains(group.group)) {
                    viewModel.selectedId = $0
                }
            }
            .padding(.top, Tokens.Spacing.loose)
        }
    }

    // MARK: - At a glance

    private var glance: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text("At a glance")
                    .textStyle(Typography.sectionTitle)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Text("of \(viewModel.everyone.count) rowers")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .padding(.horizontal, 4)
            .padding(.top, Tokens.Spacing.sectionTop)
            .padding(.bottom, Tokens.Spacing.tight)

            VStack(spacing: 0) {
                ForEach(viewModel.practices) { practice in
                    glanceRow(practice)
                }
            }
            .padding(.vertical, Tokens.Spacing.tight)
            .padding(.horizontal, 4)
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
        }
    }

    private func glanceRow(_ practice: Practice) -> some View {
        let counts = viewModel.counts(for: practice)
        let total = max(viewModel.audienceCount(for: practice), 1)
        let isSelected = viewModel.selected?.id == practice.id
        return Button {
            viewModel.selectedId = practice.id
        } label: {
            HStack(spacing: Tokens.Spacing.gap) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(viewModel.glanceLabel(practice))
                        .textStyle(Typography.meta)
                        .fontWeight(.semibold)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                    Text(practice.displayTitle)
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .lineLimit(1)
                }
                .frame(width: Tokens.Schedule.glanceLabelWidth, alignment: .leading)
                GeometryReader { proxy in
                    HStack(spacing: 0) {
                        Rectangle().fill(Tokens.Accent.brand)
                            .frame(width: proxy.size.width * CGFloat(counts.available) / CGFloat(total))
                        Rectangle().fill(Tokens.Surface.line)
                            .frame(width: proxy.size.width * CGFloat(counts.cant) / CGFloat(total))
                        Spacer(minLength: 0)
                    }
                    .background(Tokens.Surface.raised)
                    .clipShape(Capsule())
                }
                .frame(height: Tokens.Schedule.barHeight)
                Text("**\(counts.available)** ✓ · \(counts.cant) ✗")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                    .frame(width: Tokens.Schedule.glanceCountWidth, alignment: .trailing)
            }
            .padding(.horizontal, Tokens.Spacing.loose)
            .padding(.vertical, 4)
            .frame(minHeight: Tokens.Size.control)
            .background(Self.rowShape.fill(isSelected ? Tokens.Accent.brandSoft : Color.clear))
            .contentShape(Self.rowShape)
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel("\(viewModel.glanceLabel(practice)), \(practice.displayTitle): \(counts.available) available, \(counts.cant) can’t")
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    // MARK: - One session

    @ViewBuilder
    private func selectedSession(_ practice: Practice) -> some View {
        let groups = viewModel.availableGroups(for: practice)
        let calendar = viewModel.calendar
        VStack(alignment: .leading, spacing: 2) {
            Text("\(CalendarRules.dayLabel(practice.startsAt, calendar: calendar)) · \(CalendarRules.time(practice.startsAt, calendar: calendar)) \(practice.displayTitle.lowercased())")
                .textStyle(Typography.cardTitle)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.primary)
            if let place = practice.place {
                Text(place)
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .padding(.horizontal, 4)
        .padding(.top, Tokens.Spacing.group)
        HStack(alignment: .firstTextBaseline) {
            Text("Available")
                .textStyle(Typography.sectionTitle)
                .foregroundStyle(Tokens.Ink.secondary)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            // The people listed below, so the number always matches the list.
            Text("\(groups.reduce(0) { $0 + $1.people.count })")
                .textStyle(Typography.statLabel)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
        }
        .padding(.horizontal, 4)
        .padding(.top, Tokens.Spacing.sectionTop)
        if groups.isEmpty {
            Text("Nobody yet.")
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.Ink.secondary)
                .padding(.horizontal, 4)
        }
        ForEach(groups) { group in
            AvailabilityGroupList(group: group, isOpen: !viewModel.closedListGroups.contains(group.group),
                                  onToggle: { viewModel.toggleList(group.group) },
                                  onOpen: { navigate(.coachRower($0)) })
        }
        Button {
            Task { await planBoats(for: practice) }
        } label: {
            Label("Plan boats for this session", icon: .boat)
        }
        .buttonStyle(.rpGlass)
        .padding(.top, Tokens.Spacing.group)
        FormFootnote("Only available rowers are offered when you crew the boats. The boats are saved into this practice, so nothing new is added to the calendar.")
            .guidance()
        if viewModel.canAskForCrews {
            AskCrewSection(practice: practice, viewModel: viewModel)
                // A new session picked starts afresh: no sheet or open card carried over.
                .id(practice.id)
                .padding(.top, Tokens.Spacing.loose)
        }
    }

    /// Opens the water session already planned for this practice, or a new one from it.
    private func planBoats(for practice: Practice) async {
        if let existing = try? await BoatService.session(forPractice: practice.id) {
            navigate(.waterSession(existing.id))
        } else {
            navigate(.newWaterSession(WaterSessionSeed(practiceId: practice.id)))
        }
    }

    // MARK: - Races

    @ViewBuilder
    private var races: some View {
        if !viewModel.events.isEmpty {
            FormSectionTitle("Races")
            GroupedSection {
                ForEach(Array(viewModel.events.enumerated()), id: \.element.id) { index, event in
                    if index > 0 { GroupedDivider() }
                    raceRow(event)
                }
            }
        }
    }

    private func raceRow(_ event: ClubEvent) -> some View {
        let counts = viewModel.counts(for: event)
        return Button {
            navigate(.event(event.id))
        } label: {
            HStack(spacing: Tokens.Spacing.loose) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(event.name)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text([CalendarRules.eventDays(event, calendar: viewModel.calendar), event.place].compactMap { $0 }.joined(separator: " · "))
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                    Text("\(counts.available) can \(event.kind == .race ? "race" : "come") · \(counts.cant) can’t · \(counts.noAnswer) no answer")
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .padding(.horizontal, Tokens.Grouped.rowPadding)
            .padding(.vertical, Tokens.Spacing.tight)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
    }
}
