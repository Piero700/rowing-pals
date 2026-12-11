//
//  DraftPhoto.swift
//  Rowing Pals
//

import Foundation

/// One monitor photo on Review: its JPEG, and where it's already stored when the post is being
/// edited (so saving doesn't upload it again). Nil `storedPath` is a new photo.
struct DraftPhoto: Identifiable, Equatable {
    let id = UUID()
    var jpeg: Data
    var storedPath: String?
}
