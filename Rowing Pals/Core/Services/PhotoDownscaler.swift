//
//  PhotoDownscaler.swift
//  Rowing Pals
//

import ImageIO
import UIKit

/// Shrinks a photo to JPEG with its longest side capped, off the main actor. Decoding a camera
/// photo, redrawing it and encoding the JPEG ran on the main thread after every shutter press and
/// library pick; the result is the same, only where it runs moved.
nonisolated enum PhotoDownscaler {
    /// - Parameters:
    ///   - maxPixelSide: the longest side, in pixels, after shrinking.
    ///   - quality: JPEG compression quality.
    ///   - screenFormat: draw with `UIGraphicsImageRendererFormat.default()` (the library pickers)
    ///     rather than `UIGraphicsImageRendererFormat()` (the camera), as each did before.
    ///   - reencodesSmallPhotos: a photo already within the cap is encoded as it is, not redrawn.
    @concurrent
    static func jpeg(
        from data: Data,
        maxPixelSide: CGFloat,
        quality: CGFloat,
        screenFormat: Bool = false,
        reencodesSmallPhotos: Bool = false
    ) async -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let longest = max(image.size.width, image.size.height)
        guard longest > 0 else { return nil }
        if reencodesSmallPhotos, longest <= maxPixelSide {
            return image.jpegData(compressionQuality: quality)
        }
        let scale = min(1, maxPixelSide / longest)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        // Without an explicit scale the renderer uses the screen's (3x), and `size` is in points:
        // that would silently render three times the pixels.
        let format = screenFormat ? UIGraphicsImageRendererFormat.default() : UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        return resized.jpegData(compressionQuality: quality)
    }

    /// When a library photo was taken, from its own data (EXIF "date taken", with its time-zone
    /// offset when the photo has one, else the phone's time zone). Read before the photo is shrunk,
    /// since a shrunk copy keeps none of it, and used only to put a workout's screens in order: it
    /// isn't stored or posted. Nil when the photo doesn't say.
    static func takenAt(in data: Data, timeZone: TimeZone = .current) -> Date? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let exif = properties[kCGImagePropertyExifDictionary] as? [CFString: Any],
              let taken = exif[kCGImagePropertyExifDateTimeOriginal] as? String
        else { return nil }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        if let offset = exif[kCGImagePropertyExifOffsetTimeOriginal] as? String {
            formatter.dateFormat = "yyyy:MM:dd HH:mm:ssxxx"
            if let date = formatter.date(from: taken + offset) { return date }
        }
        formatter.dateFormat = "yyyy:MM:dd HH:mm:ss"
        formatter.timeZone = timeZone
        return formatter.date(from: taken)
    }
}
