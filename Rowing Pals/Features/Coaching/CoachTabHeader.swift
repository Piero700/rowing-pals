//
//  CoachTabHeader.swift
//  Rowing Pals
//

import SwiftUI

/// A coach tab's header, as the rower tabs' (CoachRowers, CoachWorkouts; decision 67): the large
/// title on the left, any round glass buttons, then the coach's own picture, which opens their
/// Profile — where Settings, Edit profile, Switch to rowing and Log out live.
struct CoachTabHeader<Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: () -> Trailing

    @State private var me: ViewerContext.Snapshot?
    @Environment(\.navigate) private var navigate
    @Environment(\.layoutWidth) private var layoutWidth

    /// Wide, the title keeps to one line (the buttons drop below it instead); compact, it is the
    /// folded header exactly as before the wide layouts.
    private var titleText: some View {
        Text(title)
            .textStyle(Typography.largeTitle)
            .foregroundStyle(Tokens.Ink.primary)
            .lineLimit(layoutWidth == .wide ? 1 : nil)
            .accessibilityAddTraits(.isHeader)
    }

    private var buttons: some View {
        HStack(spacing: Tokens.Spacing.gap) {
            trailing()
            Button {
                navigate(.coachProfile)
            } label: {
                AvatarPlaceholder(diameter: Tokens.Size.iconButton, name: me?.displayName, userId: me?.userId)
                    .overlay { Circle().strokeBorder(Tokens.Glass.edge, lineWidth: 1) }
                    .contentShape(Circle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityLabel("Your profile and settings")
        }
    }

    private var singleLine: some View {
        HStack(spacing: Tokens.Spacing.gap) {
            titleText
            Spacer(minLength: 0)
            buttons
        }
    }

    var body: some View {
        // Wide, the list is a narrow pane: when the title and buttons don't fit on one line, the
        // title takes a line to itself and the buttons the next.
        Group {
            if layoutWidth == .wide {
                ViewThatFits(in: .horizontal) {
                    singleLine
                    VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                        titleText
                        buttons
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            } else {
                singleLine
            }
        }
        .padding(.top, Tokens.Spacing.tight)
        .padding(.horizontal, Tokens.Spacing.headerHorizontal)
        .padding(.bottom, 14)
        .frame(minHeight: Tokens.Size.headerMinHeight)
        .background(Tokens.Base.ground)
        .task { me = try? await ViewerContext.shared.current() }
    }
}

extension CoachTabHeader where Trailing == EmptyView {
    init(title: String) {
        self.init(title: title) { EmptyView() }
    }
}
