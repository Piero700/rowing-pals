//
//  SettingsAvailabilityDayRow.swift
//  Rowing Pals
//

import SwiftUI

/// Coaches choose the day rowers are asked which sessions they can make next week, or Off
/// (decision 131). Hidden until the database has the setting.
struct SettingsAvailabilityDayRow: View {
    @State private var day: AvailabilityDay?
    @State private var errorMessage: String?

    var body: some View {
        // A container that is always there, so the load runs before there is a day to show.
        VStack(alignment: .leading, spacing: 0) {
            if let day {
                SettingsDivider()
                SettingsStackedRow(title: "Ask rowers about next week",
                                   subtitle: errorMessage ?? "An alert at 18:00 to those who haven’t said which sessions they can make.") {
                    Menu {
                        Picker("Ask rowers about next week", selection: Binding(get: { day }, set: { new in Task { await choose(new) } })) {
                            ForEach(AvailabilityDay.allCases, id: \.self) { Text($0.label).tag($0) }
                        }
                    } label: {
                        HStack {
                            Text(day == .never ? "Off" : "Every \(day.label)")
                                .textStyle(Typography.detail)
                            Spacer(minLength: 0)
                            RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        }
                        .foregroundStyle(Tokens.Accent.brand)
                        .frame(minHeight: Tokens.Size.minTap)
                        .contentShape(Rectangle())
                    }
                }
            }
        }
        .task { day = try? await CalendarService.availabilityDay() }
    }

    private func choose(_ new: AvailabilityDay) async {
        guard let old = day, old != new else { return }
        day = new
        do {
            try await CalendarService.setAvailabilityDay(new)
            errorMessage = nil
        } catch {
            day = old
            errorMessage = "Couldn’t change the day. \(error.localizedDescription)"
        }
    }
}
