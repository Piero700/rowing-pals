//
//  ThumbnailDecoder.swift
//  Rowing Pals
//

import ImageIO
import UIKit

/// Decodes a small copy of a photo for a thumbnail, without ever holding the full-size bitmap.
nonisolated enum ThumbnailDecoder {
    /// A copy whose longest side is at most `maxPixel` pixels; nil if the data isn't an image.
    static func thumbnail(from data: Data, maxPixel: CGFloat) -> UIImage? {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        else { return nil }
        return UIImage(cgImage: image)
    }
}
