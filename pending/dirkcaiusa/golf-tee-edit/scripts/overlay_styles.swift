import Foundation
import CoreGraphics
import CoreText

enum OverlayTemplate: String, CaseIterable {
    case A, B, D
    var background: [UInt32] { self == .A ? [470, 512, 512] : [235, 512, 512] }
    var ink: [UInt32] { [880, 512, 512] }
    var accent: [UInt32] {
        switch self {
        case .A: return [760, 495, 485]
        case .B: return [650, 455, 660]
        case .D: return [740, 600, 360]
        }
    }
    var trail: [UInt32] { self == .A ? [910, 512, 512] : accent }
    var font: String { self == .D ? "Menlo-Bold" : "PingFangSC-Semibold" }
}

func templateArguments(_ raw: [String]) throws -> (OverlayTemplate, [String]) {
    var args: [String] = [], choice: OverlayTemplate?
    var i = 0
    while i < raw.count {
        if raw[i] == "--template" {
            try require(choice == nil && i + 1 < raw.count, "Specify --template once with A, B or D.")
            guard let value = OverlayTemplate(rawValue: raw[i + 1].uppercased()) else {
                throw ToolError(description: "Unknown template; choose A, B or D.")
            }
            choice = value; i += 2
        } else { args.append(raw[i]); i += 1 }
    }
    return (choice ?? .A, args)
}

struct TrailVertex { let point: CGPoint; let strength: Double }
func trailVertices(_ points: [CGPoint], _ times: [Double], _ elapsed: Double, _ maxLength: Double) -> [TrailVertex] {
    guard points.count > 1, points.count == times.count, maxLength > 0 else { return [] }
    var result = [TrailVertex(point: points.last!, strength: 1.0)]
    var travelled = 0.0
    for i in stride(from: points.count - 1, through: 1, by: -1) {
        let newer = points[i], older = points[i - 1]
        let distance = hypot(Double(newer.x - older.x), Double(newer.y - older.y))
        let age = max(0, elapsed - times[i]), interval = times[i] - times[i - 1]
        if age >= 0.45 || travelled >= maxLength { break }
        if distance == 0 { continue }
        let fraction = min(1, (maxLength - travelled) / distance, interval > 0 ? (0.45 - age) / interval : 1)
        let steps = max(1, Int(ceil(distance * fraction / 8)))
        for step in 1...steps {
            let f = fraction * Double(step) / Double(steps)
            let strength = max(0, min(1 - (age + interval * f) / 0.45, 1 - (travelled + distance * f) / maxLength))
            result.append(TrailVertex(point: CGPoint(x: newer.x + (older.x - newer.x) * f,
                                                    y: newer.y + (older.y - newer.y) * f), strength: strength))
        }
        travelled += distance * fraction
        if fraction < 1 { break }
    }
    return result.reversed()
}

struct HoleScore: Decodable {
    let hole_label: String?
    let par: Int?
    let gross_score: Int?
    let completion: String
    let score_source: String?
    let result_after_frame: Int
}
struct HoleMapFeature: Decodable { let kind: String; let points: [[Double]] }
struct HoleMap: Decodable {
    let course: String
    let hole_label: String
    let par: Int?
    let attribution: String
    let tee: [Double]
    let green: [Double]
    let features: [HoleMapFeature]
    let corner: String?
}
struct Scorecard: Decodable {
    let start_frame: Int
    let end_frame_exclusive: Int
    let par: Int?
    let stroke: Int?
    let shot_label: String?
    let hole_label: String?
    let gross_score: Int?
    let completion: String?
    let score_source: String?
    let result_after_frame: Int?
    let completed_holes: [HoleScore]?
    let upcoming_holes: [String]?
    let show_progress: Bool?
    let summary: Bool?
    let scope: String?
    let total_holes: Int?
    let x: Double?
    let y: Double?
    let width: Double?
    let hole_map: HoleMap?
    var mapOnly: Bool { hole_map != nil && par == nil && stroke == nil && gross_score == nil && summary != true && completed_holes == nil }
}
struct CardLayer { let mask: [UInt8]; let color: [UInt32] }
struct CardRaster { let x: Int; let y: Int; let w: Int; let h: Int; let layers: [CardLayer] }

func relativeScore(_ value: Int) -> String { value == 0 ? "E" : (value > 0 ? "+\(value)" : "\(value)") }
func scoreTotals(_ holes: [HoleScore]) -> (gross: Int?, relative: Int?) {
    guard !holes.isEmpty, holes.allSatisfy({ $0.gross_score != nil }) else { return (nil, nil) }
    let gross = holes.reduce(0) { $0 + $1.gross_score! }
    return (gross, holes.allSatisfy({ $0.par != nil }) ? gross - holes.reduce(0) { $0 + $1.par! } : nil)
}
func validateScorecard(_ card: Scorecard) throws {
    if let map = card.hole_map {
        func point(_ p: [Double]) -> Bool { p.count == 2 && p.allSatisfy { $0.isFinite && $0 >= 0 && $0 <= 1 } }
        try require(["left", "right"].contains(map.corner ?? "right") && point(map.tee) && point(map.green), "Invalid hole-map corner or landmarks.")
        try require(!map.course.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && map.course.count <= 100 &&
                    !map.hole_label.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && map.hole_label.count <= 24 &&
                    !map.attribution.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && map.attribution.count <= 80,
                    "Hole maps need a course, hole label and source attribution.")
        try require(map.par == nil || (map.par! > 0 && map.par! <= 20), "Invalid hole-map par.")
        try require(!map.features.isEmpty && map.features.count <= 256 && map.features.allSatisfy {
            ["fairway", "green", "tee", "bunker", "water"].contains($0.kind) &&
            $0.points.count >= 3 && $0.points.count <= 4096 && $0.points.allSatisfy(point)
        }, "Invalid hole-map geometry.")
        try require(card.summary != true && (card.hole_label == nil || card.hole_label == map.hole_label) &&
                    (card.par == nil || map.par == nil || card.par == map.par), "Hole map conflicts with scorecard identity.")
        if card.mapOnly { return }
    }
    let holes = card.completed_holes ?? []
    try require(["selected", "round"].contains(card.scope ?? "selected"), "Score scope must be selected or round.")
    try require(holes.count <= 18, "Split score summaries longer than 18 holes.")
    if card.scope == "round" {
        try require([9, 18].contains(card.total_holes ?? 0) && holes.count <= card.total_holes!, "Round scope needs total_holes 9 or 18.")
        if card.summary == true { try require(holes.count == card.total_holes, "A full-round summary needs every hole, including unknown scores.") }
    }
    var labels = Set<String>()
    for hole in holes {
        if let label = hole.hole_label {
            try require(!label.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && labels.insert(label).inserted, "Completed hole labels must be nonempty and unique.")
        }
        try require(hole.result_after_frame >= 0 && hole.result_after_frame <= card.start_frame, "Completed scores cannot appear before their result frame.")
        try require(["holed", "conceded", "picked_up", "unknown"].contains(hole.completion), "Invalid completed-hole state.")
        if let par = hole.par { try require(par > 0 && par <= 20, "Invalid completed-hole par.") }
        if let score = hole.gross_score {
            try require(score > 0 && score <= 1000 && !(hole.score_source ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                        "Completed score needs a positive score and source.")
            try require(hole.completion != "unknown", "A scored completed hole needs its completion state.")
        }
    }
    if card.summary == true {
        try require(!holes.isEmpty && card.stroke == nil && card.gross_score == nil, "Summary cards need completed_holes and no current stroke/score.")
        return
    }
    try require((card.par ?? 0) > 0 && card.par! <= 20, "Scorecard par must be positive.")
    if let score = card.gross_score {
        try require(score > 0 && score <= 1000 && card.stroke == nil && !(card.score_source ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                    "Final score needs a positive confirmed score and its source, without a current stroke.")
        try require(["holed", "conceded", "picked_up"].contains(card.completion ?? ""), "Final score needs an honest completion state.")
        try require(card.result_after_frame != nil && card.result_after_frame! >= 0 && card.start_frame >= card.result_after_frame!,
                    "Do not show the final score before its confirmed result frame.")
        if card.completed_holes != nil {
            guard let last = holes.last else { throw ToolError(description: "Final cumulative ledger must include the current hole.") }
            try require(last.hole_label == card.hole_label && last.par == card.par && last.gross_score == score && last.completion == card.completion,
                        "Final cumulative ledger must end with the matching current-hole result.")
        }
    } else {
        try require((card.stroke ?? 0) > 0 && card.stroke! <= 1000, "Playing scorecards need a confirmed stroke number.")
        if let label = card.hole_label { try require(!labels.contains(label), "The current hole is still in progress; do not count its final score yet.") }
    }
}

// Only small graphic masks are rasterized; the source stays in native HLG P010.
func cardRasters(_ card: Scorecard, _ w: Int, _ h: Int, _ cw: Double, _ ch: Double, _ style: OverlayTemplate) throws -> [CardRaster] {
    let holes = card.completed_holes ?? []
    let totals = scoreTotals(holes)
    let isSummary = card.summary == true
    let compact = style == .D && card.gross_score == nil
    let designHeight: CGFloat = isSummary ? (holes.count > 9 ? 258 : 144) : (compact ? 120 : 160) + (card.completed_holes == nil ? 0 : 48)
    let px = (card.x ?? cw * 0.06) * Double(w) / cw
    let py = (card.y ?? ch * 0.10) * Double(h) / ch
    let pw = (card.width ?? cw * (isSummary ? 0.86 : 0.48)) * Double(w) / cw
    var rasters: [CardRaster] = []
    func raster(_ rx: Double, _ ry: Double, _ rw: Double, _ dh: CGFloat, _ paint: (CGContext, ([UInt32], (CGContext) -> Void) -> Void, (CGContext, String, CGFloat, CGFloat, CGFloat, CGFloat) -> Void) -> Void) throws {
        let rh = rw * Double(dh) / 600
        try require([rx, ry, rw, rh].allSatisfy { $0.isFinite } && rx >= 0 && ry >= 0 && rw >= 120 && rx + rw <= Double(w) && ry + rh <= Double(h), "Scorecard lies outside the frame or is too small.")
        let x = Int(rx) & ~1, y = Int(ry) & ~1, width = Int(rw) & ~1, height = Int(rh) & ~1
        var layers: [CardLayer] = []
        func layer(_ color: [UInt32], _ draw: (CGContext) -> Void) {
            var mask = [UInt8](repeating: 0, count: width * height)
            mask.withUnsafeMutableBytes { bytes in
                let ctx = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
                                    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
                ctx.translateBy(x: 0, y: CGFloat(height)); ctx.scaleBy(x: CGFloat(width) / 600, y: -CGFloat(height) / dh)
                let radius: CGFloat = style == .A ? 22 : (style == .B ? 8 : 12)
                ctx.addPath(CGPath(roundedRect: CGRect(x: 0, y: 0, width: 600, height: dh), cornerWidth: radius, cornerHeight: radius, transform: nil)); ctx.clip()
                ctx.setFillColor(gray: 1, alpha: 1); draw(ctx)
            }
            layers.append(CardLayer(mask: mask, color: color))
        }
        func text(_ ctx: CGContext, _ value: String, _ tx: CGFloat, _ ty: CGFloat, _ maxWidth: CGFloat, _ size: CGFloat) {
            func line(_ size: CGFloat) -> CTLine {
                let attrs = [kCTFontAttributeName: CTFontCreateWithName(style.font as CFString, size, nil), kCTForegroundColorAttributeName: CGColor(gray: 1, alpha: 1)] as CFDictionary
                return CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, value as CFString, attrs)!)
            }
            var run = line(size)
            let length = CGFloat(CTLineGetTypographicBounds(run, nil, nil, nil))
            let fitted = length > maxWidth ? size * maxWidth / length : size
            if fitted != size { run = line(fitted) }
            ctx.saveGState(); ctx.translateBy(x: tx, y: ty + fitted); ctx.scaleBy(x: 1, y: -1)
            ctx.textMatrix = .identity; ctx.textPosition = .zero; CTLineDraw(run, ctx); ctx.restoreGState()
        }
        layer(style.background) { ctx in
            ctx.setFillColor(gray: style == .A ? 0.42 : (style == .D ? 0.78 : 0.95), alpha: 1)
            ctx.fill(CGRect(x: 0, y: 0, width: 600, height: dh))
        }
        // The context argument is supplied inside a layer so text always paints into a mask.
        layer(style.ink) { ctx in paint(ctx, layer, text) }
        rasters.append(CardRaster(x: x, y: y, w: width, h: height, layers: layers))
    }
    if let map = card.hole_map {
        let mapX = Double(w) * (map.corner == "left" ? 0.06 : 0.70)
        try raster(mapX, Double(h) * 0.10, Double(w) * 0.24, 900) { ctx, layer, text in
            layer(style.background) { background in
                background.setFillColor(gray: 0.82, alpha: 1)
                background.fill(CGRect(x: 0, y: 0, width: 600, height: 900))
            }
            let colors: [String: [UInt32]] = ["fairway": [590, 450, 460], "green": [720, 445, 450],
                "tee": [760, 475, 480], "bunker": [800, 470, 530], "water": [530, 590, 455]]
            func mapped(_ p: [Double]) -> CGPoint { CGPoint(x: 40 + p[0] * 520, y: 150 + p[1] * 640) }
            for feature in map.features {
                layer(colors[feature.kind]!) { shape in
                    shape.beginPath(); shape.move(to: mapped(feature.points[0]))
                    for p in feature.points.dropFirst() { shape.addLine(to: mapped(p)) }
                    shape.closePath(); shape.fillPath()
                }
            }
            text(ctx, map.course, 28, 20, 544, 38)
            text(ctx, [map.hole_label, map.par.map { "PAR \($0)" }].compactMap { $0 }.joined(separator: " · "), 28, 69, 544, 52)
            text(ctx, map.attribution, 28, 845, 544, 24)
            let tee = mapped(map.tee), green = mapped(map.green)
            ctx.fillEllipse(in: CGRect(x: tee.x - 5, y: tee.y - 5, width: 10, height: 10))
            ctx.fill(CGRect(x: green.x - 1, y: green.y - 25, width: 2, height: 25))
            ctx.beginPath(); ctx.move(to: CGPoint(x: green.x, y: green.y - 25))
            ctx.addLine(to: CGPoint(x: green.x + 16, y: green.y - 18))
            ctx.addLine(to: CGPoint(x: green.x, y: green.y - 11)); ctx.closePath(); ctx.fillPath()
        }
        if card.mapOnly { return rasters }
    }
    let scopeLabel = card.scope == "round" ? "累计" : "所选累计"
    try raster(px, py, pw, designHeight) { ctx, layer, text in
        if isSummary {
            text(ctx, card.scope == "round" ? "\(holes.count) 洞成绩" : "所选 \(holes.count) 洞", 20, 10, 450, 24)
            for offset in stride(from: 0, to: holes.count, by: 9) {
                let top = CGFloat(46 + (offset / 9) * 114)
                let group = Array(holes.dropFirst(offset).prefix(9))
                let cell = CGFloat(410) / CGFloat(group.count)
                for (row, name) in ["洞", "PAR", "杆数"].enumerated() { text(ctx, name, 20, top + CGFloat(row * 28), 48, 19) }
                for (i, hole) in group.enumerated() {
                    for (row, value) in [hole.hole_label ?? "—", hole.par.map(String.init) ?? "—", hole.gross_score.map(String.init) ?? "—"].enumerated() {
                        let font: CGFloat = row == 0 ? 19 : 23
                        let inset = max(0, (cell - CGFloat(value.count) * font * 0.62) / 2)
                        text(ctx, value, 72 + CGFloat(i) * cell + inset, top + CGFloat(row * 28), cell - inset - 3, font)
                    }
                }
            }
            let middle = designHeight / 2
            text(ctx, "合计", 508, middle - 48, 72, 19)
            text(ctx, totals.gross.map { "\($0) 杆" } ?? "未知", 502, middle - 21, 84, 25)
            text(ctx, totals.relative.map(relativeScore) ?? "—", 512, middle + 13, 72, 38)
            layer(style.accent) { separator in
                separator.setFillColor(gray: 0.4, alpha: 1)
                separator.fill(CGRect(x: 490, y: 16, width: 1.5, height: designHeight - 32))
                separator.fill(CGRect(x: 20, y: 40, width: 458, height: 1))
            }
        } else {
            let title = [card.hole_label, "PAR \(card.par!)"].compactMap { $0 }.joined(separator: "  ·  ")
            if style == .B {
                layer(style.accent) { $0.fill(CGRect(x: card.gross_score == nil ? 0 : 400, y: 50, width: card.gross_score == nil ? 170 : 200, height: 110)) }
            }
            if !compact { text(ctx, title, 24, 14, 552, 29) }
            if let score = card.gross_score {
                let delta = score - card.par!
                let names = [-2: "EAGLE", -1: "BIRDIE", 0: "PAR", 1: "BOGEY", 2: "DOUBLE BOGEY"]
                text(ctx, "\(score) 杆", 24, 56, 260, 52)
                text(ctx, "本洞 \(relativeScore(delta))", style == .B ? 414 : 306, 65, style == .B ? 162 : 270, 37)
                text(ctx, names[delta] ?? relativeScore(delta), 24, 122, 552, 22)
            } else {
                if compact {
                    text(ctx, card.hole_label ?? "本洞", 24, 18, 135, 32)
                    text(ctx, "PAR \(card.par!)", 188, 18, 150, 32)
                    text(ctx, "第 \(card.stroke!) 杆", 368, 18, 208, 32)
                    text(ctx, card.shot_label ?? "本洞进行中", 24, 74, 552, 24)
                    layer(style.accent) { $0.fill(CGRect(x: 167, y: 18, width: 2, height: 36)); $0.fill(CGRect(x: 348, y: 18, width: 2, height: 36)) }
                } else {
                    text(ctx, "第 \(card.stroke!) 杆", 24, 56, style == .B ? 128 : 552, 52)
                    text(ctx, card.shot_label ?? "本洞进行中", style == .B ? 194 : 24, style == .B ? 82 : 122, style == .B ? 382 : 552, style == .B ? 34 : 22)
                }
            }
            if card.completed_holes != nil {
                text(ctx, "\(scopeLabel) \(totals.relative.map(relativeScore) ?? (holes.isEmpty ? "—" : "未知")) · 已完成 \(holes.count) 洞", 24, designHeight - 36, 552, 24)
            }
        }
        layer(style.accent) { mark in
            mark.fill(CGRect(x: 0, y: style == .D ? designHeight - 4 : 0, width: style == .B ? 9 : 4, height: designHeight))
            if style == .D { mark.fill(CGRect(x: 0, y: designHeight - 4, width: 600, height: 4)) }
        }
    }
    if !isSummary, card.completed_holes != nil, card.show_progress != false {
        var entries = holes.suffix(card.gross_score == nil ? 2 : 3).map { hole -> String in
            let delta = hole.gross_score != nil && hole.par != nil ? relativeScore(hole.gross_score! - hole.par!) : "未知"
            return "\(hole.hole_label ?? "—") \(delta)"
        }
        if card.gross_score == nil { entries.append("\(card.hole_label ?? "本洞") 进行中") }
        entries += (card.upcoming_holes ?? []).prefix(5 - entries.count).map { "\($0) —" }
        if !entries.isEmpty {
            let progressWidth = Double(w) * 0.80
            let progressY = Double(h) * 0.79
            try require(py + pw * Double(designHeight) / 600 <= progressY, "Scorecard overlaps the hole progress ribbon.")
            try raster(Double(w) * 0.06, progressY, progressWidth, 58) { ctx, _, text in
                let cell = CGFloat(560) / CGFloat(entries.count)
                for (i, value) in entries.enumerated() { text(ctx, value, 20 + CGFloat(i) * cell, 16, cell - 10, 23) }
            }
        }
    }
    if card.hole_map != nil, let map = rasters.first {
        let bounds = CGRect(x: map.x, y: map.y, width: map.w, height: map.h)
        try require(rasters.dropFirst().allSatisfy { !bounds.intersects(CGRect(x: $0.x, y: $0.y, width: $0.w, height: $0.h)) },
                    "Hole map overlaps the scorecard; move the scorecard or choose the other map corner.")
    }
    return rasters
}
