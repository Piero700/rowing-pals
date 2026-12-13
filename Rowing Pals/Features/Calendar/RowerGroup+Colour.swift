//
//  RowerGroup+Colour.swift
//  Rowing Pals
//

import SwiftUI

extension RowerGroup {
    /// The group's colour on Who's available; Not set has none.
    var colour: Color? {
        switch self {
        case .seniorMen: Tokens.Group.seniorMen
        case .seniorWomen: Tokens.Group.seniorWomen
        case .noviceMen: Tokens.Group.noviceMen
        case .noviceWomen: Tokens.Group.noviceWomen
        case .notSet: nil
        }
    }
}
