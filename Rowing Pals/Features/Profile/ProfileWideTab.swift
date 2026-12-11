//
//  ProfileWideTab.swift
//  Rowing Pals
//

import Foundation

/// What the pill on the wide Profile picks (decision 118): the bests with a strip of recent posts,
/// every post, or the rest of the folded Overview (predictions, consistency, Season Wrapped, club).
enum ProfileWideTab: Int, CaseIterable {
    case bests, posts, more

    var label: String {
        switch self {
        case .bests: "Bests"
        case .posts: "Posts"
        case .more: "More"
        }
    }
}
