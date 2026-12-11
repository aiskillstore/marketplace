import Foundation
import AVFoundation
import CoreGraphics
import VideoToolbox

struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws {
    if !ok { throw ToolError(description: message) }
}

func blendCard(_ card: CardRaster, _ buffer: CVPixelBuffer) {
    let yp = CVPixelBufferGetBaseAddressOfPlane(buffer, 0)!.assumingMemoryBound(to: UInt16.self)
    let uvp = CVPixelBufferGetBaseAddressOfPlane(buffer, 1)!.assumingMemoryBound(to: UInt16.self)
    let ys = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0) / 2
    let uvs = CVPixelBufferGetBytesPerRowOfPlane(buffer, 1) / 2
    for layer in card.layers {
        for y in 0..<card.h { for x in 0..<card.w {
            let a = UInt32(layer.mask[y * card.w + x]); if a == 0 { continue }
            let i = (card.y + y) * ys + card.x + x
            yp[i] = UInt16((UInt32(yp[i]) * (255 - a) + (layer.color[0] << 6) * a + 127) / 255)
        } }
        for y in stride(from: 0, to: card.h, by: 2) { for x in stride(from: 0, to: card.w, by: 2) {
            let a = (UInt32(layer.mask[y * card.w + x]) + UInt32(layer.mask[y * card.w + x + 1]) +
                     UInt32(layer.mask[(y + 1) * card.w + x]) + UInt32(layer.mask[(y + 1) * card.w + x + 1]) + 2) / 4
            if a == 0 { continue }
            let i = ((card.y + y) / 2) * uvs + card.x + x
            uvp[i] = UInt16((UInt32(uvp[i]) * (255 - a) + (layer.color[1] << 6) * a + 127) / 255)
            uvp[i + 1] = UInt16((UInt32(uvp[i + 1]) * (255 - a) + (layer.color[2] << 6) * a + 127) / 255)
        } }
    }
}

@main struct RenderC {
    static func main() async {
        do { try await run() }
        catch { fputs("Error: \(error)\n", stderr); exit(1) }
    }
    static func run() async throws {
        let (style, rawArguments) = try templateArguments(CommandLine.arguments)
        let (trajectoryPath, scopedArguments) = try trajectoryArguments(rawArguments)
        let scope = try MediaScope(scopedArguments)
        let trajectories = try trajectoryPath.map { try JSONDecoder().decode(TrajectoryStyles.self, from: Data(contentsOf: scope.input($0))) } ?? .standard
        try trajectories.validate()
        print("Trajectory style: \(String(data: try JSONEncoder().encode(trajectories), encoding: .utf8)!)")
        let ballColors = try trajectories.ball.colors(), clubColors = try trajectories.club.colors()
        let args = scope.arguments
        try require(args.count == 7 || args.count == 8, "Usage: render_c INPUT.mov TRACES.json OUTPUT.mov FPS COORD_WIDTH COORD_HEIGHT [SCORECARDS.json] [--template A|B|D] [--trajectory-style JSON] --work-dir DIR")
        guard let fps = Int32(args[4]), let cw = Double(args[5]), let ch = Double(args[6]) else {
            throw ToolError(description: "FPS must be an integer; coordinate dimensions must be numeric.")
        }
        try require(fps > 0 && fps <= 120 && cw.isFinite && ch.isFinite && cw > 0 && ch > 0, "Invalid FPS or coordinate dimensions.")
        let outputURL = try scope.output(args[3])
        let traces = try JSONDecoder().decode([Trace].self, from: Data(contentsOf: scope.input(args[2])))
        let cards = args.count == 8 ? try JSONDecoder().decode([Scorecard].self, from: Data(contentsOf: scope.input(args[7]))) : []
        let asset = localAsset(try scope.input(args[1]))
        let tracks = try await asset.loadTracks(withMediaType: .video)
        try require(!tracks.isEmpty, "No video stream.")
        let track = tracks[0]
        let size = try await track.load(.naturalSize)
        let transform = try await track.load(.preferredTransform)
        let rate = try await track.load(.nominalFrameRate)
        let duration = try await asset.load(.duration)
        let formats = try await track.load(.formatDescriptions)
        try require(!formats.isEmpty, "No video format description.")
        guard let rawExt = CMFormatDescriptionGetExtensions(formats[0]) else {
            throw ToolError(description: "Missing HLG color metadata.")
        }
        let ext = rawExt as NSDictionary
        try require(ext[kCMFormatDescriptionExtension_ColorPrimaries] as? String == kCVImageBufferColorPrimaries_ITU_R_2020 as String
                    && ext[kCMFormatDescriptionExtension_TransferFunction] as? String == kCVImageBufferTransferFunction_ITU_R_2100_HLG as String
                    && ext[kCMFormatDescriptionExtension_YCbCrMatrix] as? String == kCVImageBufferYCbCrMatrix_ITU_R_2020 as String,
                    "This renderer supports BT.2020 HLG only; do not relabel SDR/PQ as HLG.")
        try require(transform == .identity, "Input still has a display transform. Render an upright clean master first.")
        try require(abs(Double(rate) - Double(fps)) < 0.001, "Input FPS differs from requested integer FPS.")
        let w = Int(size.width), h = Int(size.height)
        try require(w > 1 && h > 1 && w % 2 == 0 && h % 2 == 0, "Need even pixel dimensions.")
        try require(abs(Double(w) / Double(h) - cw / ch) < 0.0001, "Tracking canvas and video have different aspect ratios.")
        let sx = Double(w) / cw, sy = Double(h) / ch
        let unit = Double(min(w, h)) / 1080
        var cardEnd = 0
        var graphics: [[CardRaster]] = []
        for card in cards {
            try require(card.start_frame >= cardEnd && card.end_frame_exclusive > card.start_frame &&
                        Double(card.end_frame_exclusive) / Double(fps) <= duration.seconds + 0.001, "Invalid/overlapping scorecard intervals.")
            try validateScorecard(card)
            graphics.append(try cardRasters(card, w, h, cw, ch, style)); cardEnd = card.end_frame_exclusive
        }
        let regions = cards.indices.flatMap { i in graphics[i].map { graphic in
            ["start_frame": cards[i].start_frame, "end_frame_exclusive": cards[i].end_frame_exclusive,
             "x": graphic.x, "y": graphic.y, "width": graphic.w, "height": graphic.h]
        } }
        print("Overlay regions: \(String(data: try JSONSerialization.data(withJSONObject: regions, options: [.sortedKeys]), encoding: .utf8)!)")
        try validateTraces(traces, duration.seconds, Double(fps), cw, ch)
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr10BiPlanarVideoRange])
        output.alwaysCopiesSampleData = false
        reader.add(output)
        let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mov)
        let settings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.hevc, AVVideoWidthKey: w, AVVideoHeightKey: h,
            AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_2020,
                                       AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_2100_HLG,
                                       AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_2020],
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: max(5_000_000, Int(Double(w*h) * Double(fps) * 0.12)),
                AVVideoExpectedSourceFrameRateKey: fps, AVVideoMaxKeyFrameIntervalKey: fps * 2,
                AVVideoProfileLevelKey: kVTProfileLevel_HEVC_Main10_AutoLevel,
                kVTCompressionPropertyKey_HDRMetadataInsertionMode as String: kVTHDRMetadataInsertionMode_Auto]]
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr10BiPlanarVideoRange,
            kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
        writer.add(input)
        guard writer.startWriting(), reader.startReading() else {
            throw writer.error ?? reader.error ?? ToolError(description: "Could not start video pipeline.")
        }
        writer.startSession(atSourceTime: .zero)
        let mask = UnsafeMutablePointer<UInt8>.allocate(capacity: w*h)
        let ramp = UnsafeMutablePointer<UInt8>.allocate(capacity: w*h)
        defer { mask.deallocate(); ramp.deallocate() }
        let context = CGContext(data: mask, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        context.translateBy(x: 0, y: CGFloat(h)); context.scaleBy(x: 1, y: -1)
        context.setAllowsAntialiasing(true); context.setShouldAntialias(true)
        context.setLineCap(.round); context.setLineJoin(.round)
        let rampContext = CGContext(data: ramp, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        rampContext.translateBy(x: 0, y: CGFloat(h)); rampContext.scaleBy(x: 1, y: -1)
        rampContext.setShouldAntialias(false); rampContext.setLineCap(.round)
        // Club is underneath the brighter ball trail when both are active.
        let layeredTraces = traces.filter { $0.kind == "club" } + traces.filter { $0.kind != "club" }
        let groupEnds = traceGroupEnds(layeredTraces)
        let traceSamples = layeredTraces.map { tr in
            let look = tr.kind == "club" ? trajectories.club : trajectories.ball
            let points = tr.points.map { CGPoint(x: $0[0]*sx, y: $0[1]*sy) }
            return smoothTraceSamples(points, tr.times, unit, tolerance: min(5,look.width_px*0.3)*unit)
        }
        var frame = 0
        while let sample = output.copyNextSampleBuffer() {
            try autoreleasepool {
                let t = Double(frame) / Double(fps)
                try require(abs(CMSampleBufferGetPresentationTimeStamp(sample).seconds - t) < 0.2 / Double(fps),
                            "Input is not zero-based CFR; use a timestamp-aware workflow.")
                guard let source = CMSampleBufferGetImageBuffer(sample), let pool = adaptor.pixelBufferPool else {
                    throw ToolError(description: "Missing decoded frame or writer pool.")
                }
                var dest: CVPixelBuffer?
                CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &dest)
                guard let buffer = dest else { throw ToolError(description: "Could not allocate video frame.") }
                try require(CVPixelBufferGetWidth(source) == w && CVPixelBufferGetHeight(source) == h, "Unexpected decoded geometry.")
                CVBufferSetAttachment(buffer, kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_2020, .shouldPropagate)
                CVBufferSetAttachment(buffer, kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_ITU_R_2100_HLG, .shouldPropagate)
                CVBufferSetAttachment(buffer, kCVImageBufferYCbCrMatrixKey, kCVImageBufferYCbCrMatrix_ITU_R_2020, .shouldPropagate)
                CVPixelBufferLockBaseAddress(source, .readOnly); CVPixelBufferLockBaseAddress(buffer, [])
                for plane in 0..<2 {
                    let srcStride = CVPixelBufferGetBytesPerRowOfPlane(source, plane)
                    let dstStride = CVPixelBufferGetBytesPerRowOfPlane(buffer, plane)
                    for y in 0..<CVPixelBufferGetHeightOfPlane(buffer, plane) {
                        memcpy(CVPixelBufferGetBaseAddressOfPlane(buffer, plane)!.advanced(by: y*dstStride),
                               CVPixelBufferGetBaseAddressOfPlane(source, plane)!.advanced(by: y*srcStride), min(srcStride, dstStride))
                    }
                }
                for (index, tr) in layeredTraces.enumerated() {
                    let isClub = tr.kind == "club"
                    let look = isClub ? trajectories.club : trajectories.ball
                    guard let display = tracePresentation(tr, groupEnds[index], look, t) else { continue }
                    let colors = isClub ? clubColors : ballColors
                    let elapsed = display.elapsed
                    let vertices = trailVertices(traceSamples[index], elapsed, Double(h)*look.max_length_ratio,
                                                 look.tail_seconds, unit, startTaper: look.width_px*2*unit)
                    let pts = vertices.map { $0.point }
                    if pts.count > 1 {
                        let opacity = display.opacity
                        let margin = Int((look.width_px+4)*unit)+2
                        let x0 = max(0, Int(pts.map{$0.x}.min()!)-margin) & ~1
                        let x1 = min(w, Int(pts.map{$0.x}.max()!)+margin) & ~1
                        let y0 = max(0, Int(pts.map{$0.y}.min()!)-margin) & ~1
                        let y1 = min(h, Int(pts.map{$0.y}.max()!)+margin) & ~1
                        if x0 >= x1 || y0 >= y1 { continue }
                        let yp = CVPixelBufferGetBaseAddressOfPlane(buffer, 0)!.assumingMemoryBound(to: UInt16.self)
                        let uvp = CVPixelBufferGetBaseAddressOfPlane(buffer, 1)!.assumingMemoryBound(to: UInt16.self)
                        let ys = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)/2
                        let uvs = CVPixelBufferGetBytesPerRowOfPlane(buffer, 1)/2
                        for pass in 0..<(isClub ? 2 : 3) {
                            memset(mask, 0, w*h)
                            if pass == 1 { memset(ramp, 0, w*h) }
                            for i in 1..<pts.count {
                                let strength = vertices[i].strength
                                let taper = strength*strength*(3-2*strength)
                                let width = look.width_px*(0.12+0.88*taper)
                                let passWidth = pass == 0 ? width+2 : (pass == 1 ? width : width*0.22)
                                let alpha = pow(strength, 0.8)*opacity*(pass == 0 ? 0.25 : (pass == 1 ? 1 : 0.65))
                                context.setStrokeColor(gray: CGFloat(alpha), alpha: 1)
                                context.setLineWidth(CGFloat(passWidth*unit))
                                context.beginPath(); context.move(to: pts[i-1]); context.addLine(to: pts[i]); context.strokePath()
                                if pass == 1 {
                                    rampContext.setStrokeColor(gray: CGFloat(pow(strength, 3)), alpha: 1)
                                    rampContext.setLineWidth(CGFloat((passWidth+2)*unit))
                                    rampContext.beginPath(); rampContext.move(to: pts[i-1]); rampContext.addLine(to: pts[i]); rampContext.strokePath()
                                }
                            }
                            clearTraceOcclusion(context, tr.occlusions, t-tr.start, sx, sy)
                            let fixedColor: [UInt32] = pass == 0 ? [150,512,512] : [910,512,512]
                            for y in y0..<y1 { for x in x0..<x1 {
                                let a = UInt32(mask[y*w+x]); if a == 0 { continue }; let i = y*ys+x
                                let color = pass == 1 ? colors[Int(ramp[y*w+x])] : fixedColor
                                yp[i] = UInt16((UInt32(yp[i])*(255-a)+(color[0]<<6)*a+127)/255)
                            } }
                            for y in stride(from: y0, to: y1, by: 2) { for x in stride(from: x0, to: x1, by: 2) {
                                let offsets = [y*w+x, y*w+x+1, (y+1)*w+x, (y+1)*w+x+1]
                                let sum = offsets.reduce(UInt32(0)) { $0 + UInt32(mask[$1]) }
                                if sum == 0 { continue }
                                let a = (sum+2)/4, i = (y/2)*uvs+x
                                let weight = pass == 1 ? offsets.reduce(UInt32(0)) { $0 + UInt32(mask[$1])*UInt32(ramp[$1]) }/sum : 0
                                let color = pass == 1 ? colors[Int(weight)] : fixedColor
                                uvp[i] = UInt16((UInt32(uvp[i])*(255-a)+(color[1]<<6)*a+127)/255)
                                uvp[i+1] = UInt16((UInt32(uvp[i+1])*(255-a)+(color[2]<<6)*a+127)/255)
                            } }
                        }
                    }
                }
                if let index = cards.firstIndex(where: { frame >= $0.start_frame && frame < $0.end_frame_exclusive }) {
                    for graphic in graphics[index] { blendCard(graphic, buffer) }
                }
                CVPixelBufferUnlockBaseAddress(source, .readOnly); CVPixelBufferUnlockBaseAddress(buffer, [])
                while !input.isReadyForMoreMediaData {
                    if writer.status == .failed { throw writer.error! }
                    Thread.sleep(forTimeInterval: 0.002)
                }
                guard adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: fps)) else {
                    throw writer.error ?? ToolError(description: "Could not write video frame.")
                }
            }
            frame += 1
            if frame % 300 == 0 { print("Rendered \(frame) frames"); fflush(stdout) }
        }
        if reader.status == .failed { throw reader.error! }
        input.markAsFinished()
        writer.endSession(atSourceTime: CMTime(value: Int64(frame), timescale: fps))
        await writer.finishWriting()
        try require(writer.status == .completed, "Video writer failed: \(String(describing: writer.error))")
        print("Rendered template \(style.rawValue): \(frame) frames, \(w)x\(h), \(fps) fps.")
    }
}
