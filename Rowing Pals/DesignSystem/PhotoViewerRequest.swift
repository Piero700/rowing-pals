//
//  PhotoViewerRequest.swift
//  Rowing Pals
//

import UIKit

/// What the viewer shows and where it opens. Photos are decoded once, when this is made.
struct PhotoViewerRequest: Identifiable {
    let id = UUID()
    let images: [UIImage]
    let startIndex: Int
}
