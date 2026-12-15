//
//  ChallengesView.swift
//  Rowing Pals
//

import SwiftUI

/// Rankings → Challenges (decision 91): the club's challenges and erg events — On now (with your
/// progress), Coming up and Finished — each opening its page; the club's coaches, owner, co-owners
/// and admins also get New challenge and New erg event. On a wide window the cards sit two across.
struct ChallengesView: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    @Binding var mode: RankingsMode
    var reselects = 0

    @State private var viewModel: ChallengesViewModel
    @Environment(\.navigate) private var navigate
    @Environment(\.layoutWidth) private var layoutWidth

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    init(mode: Binding<RankingsMode>, reselects: Int = 0) {
        _mode = mode
        self.reselects = reselects
        _viewModel = State(initialValue: ChallengesViewModel())
    }

#if DEBUG
    /// For tests, which hand in a view model that already holds challenges.
    init(viewModel: ChallengesViewModel) {
        _mode = .constant(.challenges)
        _viewModel = State(initialValue: viewModel)
    }
#endif

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                RankingsHeader(mode: $mode)

                if viewModel.canSet {
                    HStack(spacing: Tokens.Spacing.tight) {
                        Button { navigate(.newChallenge) } label: { Label("New challenge", icon: .plus) }
                            .buttonStyle(.rpGlass)
                        Button { navigate(.newErgEvent) } label: { Label("New erg event", icon: .plus) }
                            .buttonStyle(.rpGlass)
                    }
                    .padding(.top, Tokens.Spacing.loose)
                }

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
                } else if !viewModel.hasClub {
                    emptyText("Join a club to take part in its challenges and erg events.")
                } else if viewModel.onNow.isEmpty && viewModel.comingUp.isEmpty && viewModel.finished.isEmpty {
                    emptyText(viewModel.canSet
                              ? "No challenges yet. Set one — a personal target, a club total or squad against squad — or an erg event like a club 2k day."
                              : "No challenges yet. Your coaches and club admins set them; they show here and on your Feed.")
                } else {
                    section("On now", viewModel.onNow)
                    section("Coming up", viewModel.comingUp)
                    section("Finished", viewModel.finished)
                }

                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.horizontal, Tokens.Spacing.screen)
        }
        .scrollIndicators(.hidden)
        .scrollsToTopOnReselect(reselects) { await viewModel.load() }
        .background(Tokens.Base.ground)
        .tracksFloatingBar()
        .pullToRefresh { await viewModel.load() }
        .task { await viewModel.load() }
        .onReceive(NotificationCenter.default.publisher(for: .challengesChanged)) { _ in
            Task { await viewModel.load() }
        }
    }

    private func emptyText(_ text: String) -> some View {
        Text(text)
            .textStyle(Typography.meta)
            .foregroundStyle(Tokens.Ink.secondary)
            .padding(.horizontal, 4)
            .padding(.top, Tokens.Spacing.group)
    }

    @ViewBuilder
    private func section(_ title: String, _ items: [ChallengesViewModel.Item]) -> some View {
        if !items.isEmpty {
            SectionTitle(title)
                .padding(.top, Tokens.Spacing.group)
            if isWide {
                LazyVGrid(
                    columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.tight, alignment: .top),
                                   count: Tokens.Wide.challengeColumns),
                    spacing: Tokens.Spacing.tight
                ) {
                    cards(items)
                }
            } else {
                VStack(spacing: Tokens.Spacing.tight) {
                    cards(items)
                }
            }
        }
    }

    private var isWide: Bool { layoutWidth == .wide }

    private func cards(_ items: [ChallengesViewModel.Item]) -> some View {
        ForEach(items) { item in
            switch item {
            case .challenge(let challenge): challengeCard(challenge)
            case .event(let event): eventCard(event)
            }
        }
    }

    /// Wide: the two cards of a row are as tall as each other.
    private var cardFrame: (maxHeight: CGFloat?, alignment: Alignment) {
        isWide ? (.infinity, .topLeading) : (nil, .leading)
    }

    private func challengeCard(_ challenge: Challenge) -> some View {
        Button {
            navigate(.challenge(challenge.id))
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    BrandChip(text: challenge.kind.label)
                    Spacer(minLength: 0)
                    Text(ChallengeText.when(challenge))
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                Text(challenge.title)
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                    .multilineTextAlignment(.leading)
                Text(subtitle(challenge))
                    .textStyle(Typography.meta)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                if let progress = viewModel.progress(in: challenge) {
                    Text(progress.text)
                        .textStyle(Typography.meta)
                        .fontWeight(.semibold)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .padding(.top, 4)
                    ChallengeBar(fraction: progress.fraction, isMine: challenge.kind != .clubTotal, isDone: progress.isDone)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: cardFrame.maxHeight, alignment: cardFrame.alignment)
            .padding(Tokens.Spacing.card)
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Self.cardShape)
        }
        .buttonStyle(IconPressStyle())
    }

    /// "1 – 30 Nov · 100,000m each", "… · 2,000.0km together", "… · 3 squads".
    private func subtitle(_ challenge: Challenge) -> String {
        let goal: String
        switch challenge.kind {
        case .target: goal = challenge.targetM.map { "\(ChallengeText.metres($0)) each" } ?? ""
        case .clubTotal: goal = challenge.targetM.map { "\(ChallengeText.metres($0)) together" } ?? ""
        case .squads: goal = "\(challenge.squadIds.count) squads"
        }
        return "\(ChallengeText.days(challenge)) · \(goal)"
    }

    private func eventCard(_ event: ErgEvent) -> some View {
        Button {
            navigate(.ergEvent(event.id))
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    BrandChip(text: "Erg event · \(event.pieceLabel)")
                    Spacer(minLength: 0)
                    Text(ChallengeText.when(event))
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .lineLimit(1)
                }
                Text(event.title)
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                    .multilineTextAlignment(.leading)
                Text(ChallengeText.window(event))
                    .textStyle(Typography.meta)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .frame(maxWidth: .infinity, maxHeight: cardFrame.maxHeight, alignment: cardFrame.alignment)
            .padding(Tokens.Spacing.card)
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Self.cardShape)
        }
        .buttonStyle(IconPressStyle())
    }
}
