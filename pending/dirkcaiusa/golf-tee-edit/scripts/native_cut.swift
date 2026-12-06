import Foundation
import AVFoundation

struct Clip: Decodable {
    let source_path: String
    let start_frame: Int64
    let end_frame_exclusive: Int64
}
struct Edit: Decodable { let fps: Int32; let clips: [Clip] }
struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws {
    if !ok { throw ToolError(description: message) }
}

@main struct NativeCut {
    static func main() async {
        do { try await run() }
        catch { fputs("Error: \(error)\n", stderr); exit(1) }
    }
    static func run() async throws {
        let args = CommandLine.arguments
        try require(args.count == 3, "Usage: native_cut EDIT.json OUTPUT.mov")
        let edit = try JSONDecoder().decode(Edit.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
        try require(edit.fps > 0 && edit.fps <= 120 && !edit.clips.isEmpty, "Need a positive integer FPS and at least one clip.")
        try require(!FileManager.default.fileExists(atPath: args[2]), "Output exists; use a new output path.")
        let composition = AVMutableComposition()
        let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
        var cursor = CMTime.zero
        var firstSize: CGSize?
        var firstTransform: CGAffineTransform?
        var firstColors: [String]?
        for (index, clip) in edit.clips.enumerated() {
            try require(clip.start_frame >= 0 && clip.end_frame_exclusive > clip.start_frame, "Invalid cut range at clip \(index + 1).")
            let asset = AVURLAsset(url: URL(fileURLWithPath: clip.source_path))
            let tracks = try await asset.loadTracks(withMediaType: .video)
            try require(!tracks.isEmpty, "No video: \(clip.source_path)")
            let track = tracks[0]
            let size = try await track.load(.naturalSize)
            let transform = try await track.load(.preferredTransform)
            let duration = try await asset.load(.duration)
            let formats = try await track.load(.formatDescriptions)
            try require(!formats.isEmpty, "No video format description.")
            guard let rawExt = CMFormatDescriptionGetExtensions(formats[0]) else {
                throw ToolError(description: "Missing source color metadata; inspect before exporting.")
            }
            let ext = rawExt as NSDictionary
            let colors = [kCMFormatDescriptionExtension_ColorPrimaries, kCMFormatDescriptionExtension_TransferFunction,
                          kCMFormatDescriptionExtension_YCbCrMatrix].map { ext[$0] as? String ?? "unknown" }
            try require(!colors.contains("unknown"), "Incomplete source color metadata; inspect the source before exporting.")
            try require(Double(clip.end_frame_exclusive) / Double(edit.fps) <= duration.seconds + 0.001, "Cut exceeds source duration at clip \(index + 1).")
            if index == 0 {
                firstSize = size; firstTransform = transform; firstColors = colors
                video.preferredTransform = transform
            } else {
                try require(size == firstSize && transform == firstTransform && colors == firstColors,
                            "Mixed geometry/orientation/color at clip \(index + 1); normalize deliberately before combining.")
            }
            let range = CMTimeRange(start: CMTime(value: clip.start_frame, timescale: edit.fps),
                                    duration: CMTime(value: clip.end_frame_exclusive - clip.start_frame, timescale: edit.fps))
            // iPhone nominal FPS may be rounded; verify actual sample timestamps instead.
            let check = try AVAssetReader(asset: asset)
            let packets = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
            check.add(packets)
            guard check.startReading() else { throw check.error ?? ToolError(description: "Cannot read source timestamps.") }
            var stamps: [Double] = []
            while let packet = packets.copyNextSampleBuffer() {
                let pts = CMSampleBufferGetPresentationTimeStamp(packet).seconds
                if pts >= range.start.seconds - 0.0001 && pts < range.end.seconds - 0.0001 { stamps.append(pts) }
            }
            if check.status == .failed { throw check.error! }
            stamps.sort()
            try require(stamps.count == Int(clip.end_frame_exclusive - clip.start_frame), "Clip \(index + 1): found \(stamps.count) source timestamps, expected \(clip.end_frame_exclusive - clip.start_frame); inspect VFR/PTS.")
            for (i, pts) in stamps.enumerated() {
                try require(abs(pts - Double(clip.start_frame + Int64(i)) / Double(edit.fps)) < 0.001,
                            "Source PTS are not aligned to the cut's integer time grid; inspect VFR/PTS.")
            }
            try video.insertTimeRange(range, of: track, at: cursor)
            cursor = CMTimeAdd(cursor, range.duration)
        }
        guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHEVCHighestQuality) else {
            throw ToolError(description: "HEVC export is unavailable.")
        }
        session.shouldOptimizeForNetworkUse = true
        try await session.export(to: URL(fileURLWithPath: args[2]), as: .mov)
        let result = AVURLAsset(url: URL(fileURLWithPath: args[2]))
        let resultTracks = try await result.loadTracks(withMediaType: .video)
        let resultFormats = try await resultTracks[0].load(.formatDescriptions)
        guard let resultExt = CMFormatDescriptionGetExtensions(resultFormats[0]) else {
            throw ToolError(description: "Export lost color metadata; do not deliver this output.")
        }
        let resultColors = [kCMFormatDescriptionExtension_ColorPrimaries, kCMFormatDescriptionExtension_TransferFunction,
                            kCMFormatDescriptionExtension_YCbCrMatrix].map { (resultExt as NSDictionary)[$0] as? String ?? "unknown" }
        try require(resultColors == firstColors, "AVFoundation changed the color space. Do not use this output; select another color-preserving export workflow.")
        print("Exported \(edit.clips.count) cuts, \(cursor.seconds) seconds. Add original audio separately.")
    }
}
