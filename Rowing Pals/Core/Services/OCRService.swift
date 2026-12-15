//
//  OCRService.swift
//  Rowing Pals
//

import CoreImage
import UIKit
import Vision

/// One recognized text block, kept with its normalized bounding box rather
/// than just the string — `MonitorParser` identifies which field a reading
/// belongs to by *where* it sits on screen, not what it says.
nonisolated struct RecognizedTextObservation {
    let text: String
    /// Vision's normalized coordinate space: origin bottom-left, 0...1 on
    /// both axes, y increasing *upward*. Callers translating this to a
    /// top-left-origin layout (UIKit, SwiftUI) must flip y themselves.
    let boundingBox: CGRect
    let confidence: Float
}

enum OCRError: LocalizedError {
    case invalidImage

    var errorDescription: String? {
        "Couldn't read that image."
    }
}

nonisolated extension CGImagePropertyOrientation {
    init(_ uiOrientation: UIImage.Orientation) {
        switch uiOrientation {
        case .up: self = .up
        case .upMirrored: self = .upMirrored
        case .down: self = .down
        case .downMirrored: self = .downMirrored
        case .left: self = .left
        case .leftMirrored: self = .leftMirrored
        case .right: self = .right
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

nonisolated enum OCRService {
    /// Runs on-device text recognition over a monitor photo. Accurate, not
    /// fast — this only ever runs once per segment, not live. Language
    /// correction is off: it rewrites digits into words (an "8" reads as
    /// "B", a "0" as "O") and would destroy every reading. This is not
    /// optional, however tempting it looks in testing.
    ///
    /// A monitor whose rows don't add up is read again, closer in, at two other sizes, and the
    /// readings that do add up are kept (`MonitorParser.settled`). A photo that read well the first
    /// time, or isn't a monitor, is read once.
    ///
    /// `@concurrent`: with approachable concurrency a plain `nonisolated async` function runs on
    /// its caller's actor, and every caller is on the main actor, so Vision's synchronous
    /// `perform` froze the screen for the whole read (1.2 s per photo, measured 2026-11-13).
    @concurrent
    static func recognizeText(in image: UIImage) async throws -> [RecognizedTextObservation] {
        guard let cgImage = image.cgImage else { throw OCRError.invalidImage }

        // UIImage(contentsOfFile:) reads EXIF orientation into
        // .imageOrientation, but .cgImage is the raw, un-rotated pixel
        // buffer — real phone photos of a monitor are routinely shot in
        // landscape while the monitor itself is upright, so without
        // passing this through, Vision reads sideways text badly.
        let orientation = CGImagePropertyOrientation(image.imageOrientation)
        let observations = try read(VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:]))

        guard let table = MonitorParser.tableToReadAgain(observations) else { return observations }
        let upright = CIImage(cgImage: cgImage).oriented(orientation)
        let looks = closerLookTextHeights.compactMap { height in
            // A look that fails leaves the first reading standing.
            try? closerLook(at: table, of: upright, textHeight: height)
        }
        return MonitorParser.settled(observations, by: looks)
    }

    /// How tall the numbers are, in pixels, in each closer look: one smaller and one larger than in
    /// a full-size iPhone photo (about 80). Vision misreads different digits at different sizes, so
    /// a digit read the same way at both is very likely right.
    private static let closerLookTextHeights: [CGFloat] = [45, 125]
    /// Keeps a small photo from being blown up into a huge one.
    private static let largestCloserLookScale: CGFloat = 4

    private static func closerLook(
        at table: MonitorParser.TableArea,
        of image: CIImage,
        textHeight: CGFloat
    ) throws -> [RecognizedTextObservation] {
        let size = image.extent.size
        let region = table.region
        guard region.width > 0, region.height > 0, table.textHeight > 0 else { return [] }
        let scale = min(textHeight / (table.textHeight * size.height), largestCloserLookScale)
        // Core Image's y runs upward, as Vision's does.
        let crop = CGRect(
            x: image.extent.minX + region.minX * size.width,
            y: image.extent.minY + region.minY * size.height,
            width: region.width * size.width,
            height: region.height * size.height
        )
        let scaled = image.cropped(to: crop)
            .applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale])
        guard let cgImage = CIContext().createCGImage(scaled, from: scaled.extent) else { return [] }

        return try read(VNImageRequestHandler(cgImage: cgImage, options: [:])).map { observation in
            // Back from the crop to the whole photo.
            let box = observation.boundingBox
            return RecognizedTextObservation(
                text: observation.text,
                boundingBox: CGRect(
                    x: region.minX + box.minX * region.width,
                    y: region.minY + box.minY * region.height,
                    width: box.width * region.width,
                    height: box.height * region.height
                ),
                confidence: observation.confidence
            )
        }
    }

    private static func read(_ handler: VNImageRequestHandler) throws -> [RecognizedTextObservation] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        try handler.perform([request])
        return (request.results ?? []).compactMap { observation in
            guard let candidate = observation.topCandidates(1).first else { return nil }
            return RecognizedTextObservation(
                text: candidate.string,
                boundingBox: observation.boundingBox,
                confidence: candidate.confidence
            )
        }
    }
}
