import Foundation
import AVFoundation
import CoreGraphics
import VideoToolbox
import CoreText

struct Trace: Decodable { let start: Double; let end: Double; let points: [[Double]]; let times: [Double] }
struct Scorecard: Decodable {
    let start_frame: Int
    let end_frame_exclusive: Int
    let par: Int
    let stroke: Int?
    let shot_label: String?
    let hole_label: String?
    let gross_score: Int?
    let completion: String?
    let score_source: String?
    let result_after_frame: Int?
    let x: Double?
    let y: Double?
    let width: Double?
}
struct CardLayer { let mask: [UInt8]; let color: [UInt32] }
struct CardRaster { let x: Int; let y: Int; let w: Int; let h: Int; let layers: [CardLayer] }
struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws {
    if !ok { throw ToolError(description: message) }
}

// Rasterize only the small graphic region. The source picture never passes
// through an SDR RGB compositor; masks blend into the native HLG P010 planes.
func cardRaster(_ card: Scorecard, _ w: Int, _ h: Int, _ cw: Double, _ ch: Double) throws -> CardRaster {
    let px = (card.x ?? cw * 0.06) * Double(w) / cw
    let py = (card.y ?? ch * 0.085) * Double(h) / ch
    let pw = (card.width ?? cw * 0.556) * Double(w) / cw
    try require([px, py, pw].allSatisfy { $0.isFinite } && px >= 0 && py >= 0 && pw >= 120,
                "Invalid scorecard position/width.")
    try require(px + pw <= Double(w) && py + pw * 132 / 600 <= Double(h),
                "Scorecard lies outside the frame.")
    let x = Int(px) & ~1, y = Int(py) & ~1, width = Int(pw) & ~1
    let height = Int(Double(width) * 132 / 600) & ~1
    try require(x + width <= w && y + height <= h, "Scorecard lies outside the frame.")
    let final = card.gross_score != nil
    let diff = (card.gross_score ?? card.par) - card.par
    let scoreText = diff == 0 ? "E" : (diff > 0 ? "+\(diff)" : "\(diff)")
    let resultNames = [-2: "EAGLE", -1: "BIRDIE", 0: "PAR", 1: "BOGEY", 2: "DOUBLE BOGEY"]
    var title = "PAR \(card.par)"
    if let hole = card.hole_label, !hole.isEmpty { title = "\(hole) · \(title)" }
    if let gross = card.gross_score { title += " · \(gross) 杆" }
    let outcome = card.completion == "conceded" ? "免推" : (card.completion == "picked_up" ? "捡球" : "本洞完成")
    let subtitle = final ? "\(outcome) · \(resultNames[diff] ?? scoreText)" : (card.shot_label ?? "本洞进行中")
    var layers: [CardLayer] = []
    func layer(_ color: [UInt32], _ paint: (CGContext) -> Void) {
        var mask = [UInt8](repeating: 0, count: width * height)
        mask.withUnsafeMutableBytes { bytes in
            let ctx = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
            ctx.translateBy(x: 0, y: CGFloat(height)); ctx.scaleBy(x: CGFloat(width) / 600, y: -CGFloat(height) / 132)
            ctx.setFillColor(gray: 1, alpha: 1)
            ctx.addPath(CGPath(roundedRect: CGRect(x: 0, y: 0, width: 600, height: 132), cornerWidth: 6, cornerHeight: 6, transform: nil))
            ctx.clip(); paint(ctx)
        }
        layers.append(CardLayer(mask: mask, color: color))
    }
    func text(_ ctx: CGContext, _ value: String, _ x: CGFloat, _ top: CGFloat, _ maxWidth: CGFloat, _ size: CGFloat, _ centered: Bool = false) {
        func line(_ fontSize: CGFloat) -> CTLine {
            let attrs = [kCTFontAttributeName: CTFontCreateWithName("PingFangSC-Semibold" as CFString, fontSize, nil),
                         kCTForegroundColorAttributeName: CGColor(gray: 1, alpha: 1)] as CFDictionary
            return CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, value as CFString, attrs)!)
        }
        var run = line(size)
        var length = CGFloat(CTLineGetTypographicBounds(run, nil, nil, nil))
        let fitted = length > maxWidth ? size * maxWidth / length : size
        if fitted != size { run = line(fitted); length = CGFloat(CTLineGetTypographicBounds(run, nil, nil, nil)) }
        ctx.saveGState()
        ctx.translateBy(x: x + (centered ? (maxWidth - length) / 2 : 0), y: top + fitted)
        ctx.scaleBy(x: 1, y: -1); ctx.textMatrix = .identity; ctx.textPosition = .zero
        CTLineDraw(run, ctx); ctx.restoreGState()
    }
    layer([760, 512, 512]) { $0.fill(CGRect(x: 0, y: 0, width: 600, height: 132)) }
    layer([250, 490, 465]) {
        $0.fill(CGRect(x: 0, y: 80, width: 470, height: 52))
        if !final { $0.fill(CGRect(x: 470, y: 0, width: 130, height: 132)) }
    }
    if final { layer([340, 485, 570]) { $0.fill(CGRect(x: 470, y: 0, width: 130, height: 132)) } }
    layer([145, 512, 512]) { text($0, title, 24, 20, 422, 31) }
    layer([760, 512, 512]) {
        text($0, subtitle, 24, 90, 422, 22)
        text($0, final ? scoreText : String(card.stroke!), 480, 12, 110, final ? 48 : 54, true)
        text($0, final ? "本洞" : "SHOT", 480, 88, 110, 16, true)
    }
    return CardRaster(x: x, y: y, w: width, h: height, layers: layers)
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
        let args = CommandLine.arguments
        try require(args.count == 7 || args.count == 8, "Usage: render_c INPUT.mov TRACES.json OUTPUT.mov FPS COORD_WIDTH COORD_HEIGHT [SCORECARDS.json]")
        guard let fps = Int32(args[4]), let cw = Double(args[5]), let ch = Double(args[6]) else {
            throw ToolError(description: "FPS must be an integer; coordinate dimensions must be numeric.")
        }
        try require(fps > 0 && fps <= 120 && cw.isFinite && ch.isFinite && cw > 0 && ch > 0, "Invalid FPS or coordinate dimensions.")
        try require(!FileManager.default.fileExists(atPath: args[3]), "Output exists; use a new path.")
        let traces = try JSONDecoder().decode([Trace].self, from: Data(contentsOf: URL(fileURLWithPath: args[2])))
        let cards = args.count == 8 ? try JSONDecoder().decode([Scorecard].self, from: Data(contentsOf: URL(fileURLWithPath: args[7]))) : []
        let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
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
        let unit = CGFloat(min(w, h)) / 2160
        var cardEnd = 0
        var cardRasters: [CardRaster] = []
        for card in cards {
            try require(card.start_frame >= cardEnd && card.end_frame_exclusive > card.start_frame &&
                        Double(card.end_frame_exclusive) / Double(fps) <= duration.seconds + 0.001, "Invalid/overlapping scorecard intervals.")
            try require(card.par > 0, "Scorecard par must be positive.")
            if let score = card.gross_score {
                try require(score > 0 && !(card.score_source ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                            "Final score needs a positive confirmed score and its source.")
                try require(["holed", "conceded", "picked_up"].contains(card.completion ?? ""), "Final score needs an honest completion state.")
                try require(card.result_after_frame != nil && card.result_after_frame! >= 0 && card.start_frame >= card.result_after_frame!,
                            "Do not show the final score before its confirmed result frame.")
            } else {
                try require((card.stroke ?? 0) > 0, "Playing scorecards need a confirmed stroke number.")
            }
            cardRasters.append(try cardRaster(card, w, h, cw, ch)); cardEnd = card.end_frame_exclusive
        }
        var previousEnd = 0.0
        for tr in traces {
            try require(tr.start.isFinite && tr.end.isFinite && tr.start >= previousEnd - 1e-7
                        && tr.end > tr.start && tr.end <= duration.seconds + 0.001, "Invalid/overlapping trace intervals.")
            try require(tr.points.count >= 2 && tr.points.count == tr.times.count, "Need matching point/time arrays with at least two points.")
            try require(abs(tr.times[0]) < 1e-7 && tr.times.last! < tr.end - tr.start + 0.001
                        && tr.times.last! >= tr.end - tr.start - 1 / Double(fps) - 0.001, "Trace must cover its final video frame.")
            for i in tr.points.indices {
                let p = tr.points[i]
                try require(p.count == 2 && p.allSatisfy { $0.isFinite } && p[0] >= 0 && p[0] < cw && p[1] >= 0 && p[1] < ch,
                            "Invalid/out-of-frame coordinates; stop or clip an off-screen trajectory deliberately.")
                try require(tr.times[i].isFinite && (i == 0 || tr.times[i] > tr.times[i-1]), "Trace times must increase strictly.")
            }
            previousEnd = tr.end
        }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr10BiPlanarVideoRange])
        output.alwaysCopiesSampleData = false
        reader.add(output)
        let writer = try AVAssetWriter(outputURL: URL(fileURLWithPath: args[3]), fileType: .mov)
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
        defer { mask.deallocate() }
        let context = CGContext(data: mask, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        context.translateBy(x: 0, y: CGFloat(h)); context.scaleBy(x: 1, y: -1)
        context.setAllowsAntialiasing(true); context.setShouldAntialias(true)
        context.setLineCap(.round); context.setLineJoin(.round)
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
                if let tr = traces.first(where: { t >= $0.start && t < $0.end }) {
                    let elapsed = t - tr.start
                    var pts: [CGPoint] = []
                    for i in tr.points.indices {
                        if tr.times[i] <= elapsed { pts.append(CGPoint(x: tr.points[i][0]*sx, y: tr.points[i][1]*sy)) }
                        else {
                            if i > 0 {
                                let f = (elapsed-tr.times[i-1]) / (tr.times[i]-tr.times[i-1])
                                pts.append(CGPoint(x: (tr.points[i-1][0]+f*(tr.points[i][0]-tr.points[i-1][0]))*sx,
                                                   y: (tr.points[i-1][1]+f*(tr.points[i][1]-tr.points[i-1][1]))*sy))
                            }
                            break
                        }
                    }
                    if pts.count > 1 {
                        let opacity = min(1, max(0, (tr.end-t)/0.08))
                        let margin = Int(44*unit)+2
                        let x0 = max(0, Int(pts.map{$0.x}.min()!)-margin) & ~1
                        let x1 = min(w, Int(pts.map{$0.x}.max()!)+margin) & ~1
                        let y0 = max(0, Int(pts.map{$0.y}.min()!)-margin) & ~1
                        let y1 = min(h, Int(pts.map{$0.y}.max()!)+margin) & ~1
                        let yp = CVPixelBufferGetBaseAddressOfPlane(buffer, 0)!.assumingMemoryBound(to: UInt16.self)
                        let uvp = CVPixelBufferGetBaseAddressOfPlane(buffer, 1)!.assumingMemoryBound(to: UInt16.self)
                        let ys = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)/2
                        let uvs = CVPixelBufferGetBytesPerRowOfPlane(buffer, 1)/2
                        for pass in 0..<2 {
                            memset(mask, 0, w*h)
                            let color: [UInt32] = pass == 0 ? [200,512,512] : [925,512,512]
                            context.setShadow(offset: .zero, blur: pass == 0 ? 4*unit : 0,
                                              color: CGColor(gray: 1, alpha: pass == 0 ? 0.30 : 0))
                            for i in 1..<pts.count {
                                let age = max(0, elapsed-min(elapsed, tr.times[min(i, tr.times.count-1)]))
                                if age > 0.45 { continue }
                                let tail = max(0, 1-age/0.45)
                                context.setStrokeColor(gray: CGFloat(pow(tail,0.9)*(pass == 0 ? 0.35 : 0.95)*opacity), alpha: 1)
                                context.setLineWidth(CGFloat((pass == 0 ? 7 : 3)+13*tail)*unit)
                                context.beginPath(); context.move(to: pts[i-1]); context.addLine(to: pts[i]); context.strokePath()
                            }
                            if pass == 1, let head = pts.last {
                                context.setFillColor(gray: CGFloat(opacity*0.95), alpha: 1)
                                context.fillEllipse(in: CGRect(x: head.x-6*unit, y: head.y-6*unit, width: 12*unit, height: 12*unit))
                            }
                            for y in y0..<y1 { for x in x0..<x1 {
                                let a = UInt32(mask[y*w+x]); if a == 0 { continue }; let i = y*ys+x
                                yp[i] = UInt16((UInt32(yp[i])*(255-a)+(color[0]<<6)*a+127)/255)
                            } }
                            for y in stride(from: y0, to: y1, by: 2) { for x in stride(from: x0, to: x1, by: 2) {
                                let a = (UInt32(mask[y*w+x])+UInt32(mask[y*w+x+1])+UInt32(mask[(y+1)*w+x])+UInt32(mask[(y+1)*w+x+1])+2)/4
                                if a == 0 { continue }; let i = (y/2)*uvs+x
                                uvp[i] = UInt16((UInt32(uvp[i])*(255-a)+(color[1]<<6)*a+127)/255)
                                uvp[i+1] = UInt16((UInt32(uvp[i+1])*(255-a)+(color[2]<<6)*a+127)/255)
                            } }
                        }
                    }
                }
                if let index = cards.firstIndex(where: { frame >= $0.start_frame && frame < $0.end_frame_exclusive }) {
                    blendCard(cardRasters[index], buffer)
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
        print("Rendered C style: \(frame) frames, \(w)x\(h), \(fps) fps.")
    }
}
