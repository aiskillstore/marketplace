import Foundation
import CoreGraphics
import CoreText

enum OverlayTemplate: String, CaseIterable {
    case A, B, D
    var background: [UInt32] { self == .A ? [340, 512, 512] : [235, 512, 512] }
    var ink: [UInt32] { [880, 512, 512] }
    var accent: [UInt32] {
        switch self {
        case .A: return [760, 512, 512]
        case .B: return [650, 455, 660]
        case .D: return [740, 600, 360]
        }
    }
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
struct Trace: Decodable {
    let start: Double; let end: Double; let points: [[Double]]; let times: [Double]
    let kind: String?
    let clip_end: Double?
    let occlusions: [TraceOcclusion]?
}

func validateTraces(_ traces: [Trace], _ duration: Double, _ fps: Double, _ width: Double, _ height: Double) throws {
    var ends: [String: Double] = [:]
    for tr in traces.sorted(by: { $0.start < $1.start }) {
        let kind = tr.kind ?? "ball"
        try require(kind == "ball" || kind == "club", "Trace kind must be ball or club.")
        try require(tr.start.isFinite && tr.end.isFinite && tr.start >= (ends[kind] ?? 0) - 1e-7 &&
                    tr.end > tr.start && tr.end <= duration + 0.001, "Invalid/overlapping same-kind trace intervals.")
        if let cut = tr.clip_end {
            try require(cut.isFinite && cut >= tr.end && cut <= duration + 0.001,
                        "Trace clip_end must include its observations and stay inside the video.")
        }
        try require(tr.points.count >= 2 && tr.points.count == tr.times.count, "Need matching point/time arrays with at least two points.")
        try require(abs(tr.times[0]) < 1e-7 && tr.times.last! < tr.end - tr.start + 0.001 &&
                    tr.times.last! >= tr.end - tr.start - 1 / fps - 0.001, "Trace must cover its final video frame.")
        for i in tr.points.indices {
            let p = tr.points[i]
            try require(p.count == 2 && p.allSatisfy { $0.isFinite } && p[0] >= 0 && p[0] < width && p[1] >= 0 && p[1] < height,
                        "Invalid/out-of-frame trace coordinates.")
            try require(tr.times[i].isFinite && (i == 0 || tr.times[i] > tr.times[i-1]), "Trace times must increase strictly.")
        }
        try validateTraceOcclusions(tr.occlusions, tr.times, width, height,
                                    until: tr.clip_end.map { $0 - tr.start }, fps: fps)
        ends[kind] = tr.end
    }
}

// Colors describe the overlay only. Native HLG video is never converted to RGB.
func trajectoryColor(_ hex: String) throws -> [Double] {
    try require(hex.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil, "Use a six-digit #RRGGBB trajectory color.")
    let value = UInt32(hex.dropFirst(), radix: 16)!
    let rgb = [16, 8, 0].map { shift -> Double in
        let c = Double((value >> shift) & 255) / 255
        return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
    }
    let linear2020 = [0.627404*rgb[0] + 0.329283*rgb[1] + 0.043313*rgb[2],
                      0.069097*rgb[0] + 0.919540*rgb[1] + 0.011362*rgb[2],
                      0.016391*rgb[0] + 0.088013*rgb[1] + 0.895595*rgb[2]]
    // Bright overlay white at HLG 90% remains legible over sunlit fairways.
    let enc = linear2020.map { c -> Double in
        let v = c * 0.58183759
        return v <= 1.0/12 ? sqrt(3*v) : 0.17883277*log(12*v - 0.28466892) + 0.55991073
    }
    let y = 0.2627*enc[0] + 0.6780*enc[1] + 0.0593*enc[2]
    return [64 + 876*y, 512 + 896*(enc[2]-y)/1.8814, 512 + 896*(enc[0]-y)/1.4746]
}

struct TrajectoryStyle: Codable {
    let head_color: String; let tail_color: String
    let width_px: Double; let opacity: Double; let tail_seconds: Double; let max_length_ratio: Double
    let hold_seconds: Double?; let fade_seconds: Double?

    func validate() throws {
        _ = try trajectoryColor(head_color); _ = try trajectoryColor(tail_color)
        for (value, range) in [(width_px, 1.0...32.0), (opacity, 0.0...1.0),
                               (tail_seconds, 0.05...2.0), (max_length_ratio, 0.02...3.0),
                               (hold_seconds ?? 0, 0.0...3.0), (fade_seconds ?? 0.08, 0.0...3.0)] {
            try require(value.isFinite && range.contains(value), "Trajectory width/opacity/tail/length is outside its supported range.")
        }
    }

    func colors() throws -> [[UInt32]] {
        let tail = try trajectoryColor(tail_color), head = try trajectoryColor(head_color)
        return (0...255).map { i -> [UInt32] in
            let weight = Double(i) / 255.0
            return (0..<3).map { j -> UInt32 in
                let value = tail[j] + (head[j] - tail[j]) * weight
                return UInt32(value.rounded())
            }
        }
    }
}

struct TrajectoryStyles: Codable {
    let ball: TrajectoryStyle; let club: TrajectoryStyle
    static let standard = TrajectoryStyles(
        ball: TrajectoryStyle(head_color: "#FFFFFF", tail_color: "#B9CAD8", width_px: 8.5, opacity: 0.96, tail_seconds: 2.0, max_length_ratio: 1.0, hold_seconds: 0.8, fade_seconds: 0.7),
        club: TrajectoryStyle(head_color: "#FFFFFF", tail_color: "#E5EFF5", width_px: 16, opacity: 0.85, tail_seconds: 2.0, max_length_ratio: 2.0, hold_seconds: 0.8, fade_seconds: 0.7))
    func validate() throws { try ball.validate(); try club.validate() }
}

func trajectoryArguments(_ raw: [String]) throws -> (String?, [String]) {
    var args: [String] = [], path: String?
    var i = 0
    while i < raw.count {
        if raw[i] == "--trajectory-style" {
            try require(path == nil && i + 1 < raw.count, "Specify --trajectory-style once with a JSON path.")
            path = raw[i+1]; i += 2
        } else { args.append(raw[i]); i += 1 }
    }
    return (path, args)
}

struct TraceOcclusion: Decodable { let time: Double; let polygons: [[[Double]]] }

// Separate visible segments persist together, without connecting their missing positions.
func traceGroupEnds(_ traces: [Trace]) -> [Double] {
    traces.map { tr in
        guard let cut = tr.clip_end else { return tr.end }
        return traces.filter { $0.clip_end == cut && ($0.kind ?? "ball") == (tr.kind ?? "ball") }
            .map { $0.end }.max() ?? tr.end
    }
}

func tracePresentation(_ trace: Trace, _ groupEnd: Double, _ style: TrajectoryStyle,
                       _ time: Double) -> (elapsed: Double, opacity: Double)? {
    guard time >= trace.start else { return nil }
    let retained = trace.clip_end != nil && (style.hold_seconds != nil || style.fade_seconds != nil)
    let limit = retained ? trace.clip_end! : trace.end
    guard time < limit else { return nil }
    let fade = retained ? (style.fade_seconds ?? 0.7) : 0.08
    let fadeStart = retained ? groupEnd + (style.hold_seconds ?? 0) : trace.end - fade
    guard time < fadeStart + fade - 1e-9 else { return nil }
    let remaining = time < fadeStart ? 1.0 : (fade > 0 ? max(0, 1 - (time-fadeStart)/fade) : 0)
    let opacity = style.opacity * (retained ? remaining*remaining*(3-2*remaining) : remaining)
    guard opacity > 0 else { return nil }
    return (min(time-trace.start, trace.times.last!), opacity)
}

func validateTraceOcclusions(_ occlusions: [TraceOcclusion]?, _ times: [Double], _ width: Double, _ height: Double,
                            until: Double? = nil, fps: Double? = nil) throws {
    var previous = -1.0
    for frame in occlusions ?? [] {
        let retainedFrame = until != nil && fps != nil && frame.time < until! &&
            abs(frame.time*fps! - (frame.time*fps!).rounded()) < 1e-6
        try require(frame.time.isFinite && frame.time >= 0 && frame.time > previous &&
                    (times.contains(where: { abs($0 - frame.time) < 1e-7 }) || retainedFrame),
                    "Occlusion times must be unique, ordered video frames inside the trace clip.")
        for polygon in frame.polygons {
            try require(polygon.count >= 3 && polygon.allSatisfy { p in
                p.count == 2 && p[0].isFinite && p[1].isFinite &&
                p[0] >= 0 && p[0] <= width && p[1] >= 0 && p[1] <= height
            }, "Occlusion polygons need three or more finite vertices inside the tracking canvas.")
        }
        previous = frame.time
    }
}

// Remove only overlay alpha on the reviewed frame; retain the native source underneath.
func clearTraceOcclusion(_ context: CGContext, _ occlusions: [TraceOcclusion]?, _ elapsed: Double, _ sx: Double, _ sy: Double) {
    guard let frame = occlusions?.first(where: { abs($0.time - elapsed) < 1e-7 }) else { return }
    context.saveGState()
    context.setShadow(offset: .zero, blur: 0, color: nil)
    context.setFillColor(gray: 0, alpha: 1)
    for polygon in frame.polygons {
        context.beginPath()
        context.move(to: CGPoint(x: polygon[0][0] * sx, y: polygon[0][1] * sy))
        for p in polygon.dropFirst() { context.addLine(to: CGPoint(x: p[0] * sx, y: p[1] * sy)) }
        context.closePath(); context.fillPath()
    }
    context.restoreGState()
}

// Local spatial fairing affects display geometry only; source observations stay intact.
// Pin both endpoints and cap each interior adjustment in output pixels.
func fairTraceAnchors(_ points: [CGPoint], _ distance: [Double], _ tolerance: Double) -> [CGPoint] {
    guard points.count >= 5 && tolerance > 0 else { return points }
    var result = points
    for i in 1..<(points.count-1) {
        let lo = max(0, i-2), hi = min(points.count-1, i+2)
        let radius = max(distance[i]-distance[lo], distance[hi]-distance[i])
        guard radius > 1e-8 else { continue }
        var matrix = Array(repeating: Array(repeating: 0.0, count: 5), count: 3)
        for j in lo...hi {
            let u = (distance[j]-distance[i])/radius, w = exp(-2*u*u)
            let row = [1.0, u, u*u]
            for a in 0..<3 {
                for b in 0..<3 { matrix[a][b] += w*row[a]*row[b] }
                matrix[a][3] += w*row[a]*Double(points[j].x)
                matrix[a][4] += w*row[a]*Double(points[j].y)
            }
        }
        var valid = true
        for col in 0..<3 {
            let pivot = (col..<3).max { abs(matrix[$0][col]) < abs(matrix[$1][col]) }!
            matrix.swapAt(col, pivot)
            let scale = matrix[col][col]
            if abs(scale) < 1e-10 { valid = false; break }
            for k in col..<5 { matrix[col][k] /= scale }
            for row in 0..<3 where row != col {
                let factor = matrix[row][col]
                for k in col..<5 { matrix[row][k] -= factor*matrix[col][k] }
            }
        }
        if valid {
            let dx = matrix[0][3]-Double(points[i].x), dy = matrix[0][4]-Double(points[i].y)
            let factor = min(1, tolerance/max(1e-9, hypot(dx,dy)))
            result[i] = CGPoint(x: Double(points[i].x)+factor*dx, y: Double(points[i].y)+factor*dy)
        }
    }
    return result
}

// A natural cubic in chord-distance has continuous curvature and no axis-wise
// flattening. Original timestamps control reveal; no curve spans a hidden gap.
func smoothTraceSamples(_ points: [CGPoint], _ times: [Double], _ spacing: Double,
                        until: Double = .infinity, tolerance: Double = 0) -> [(CGPoint, Double)] {
    guard points.count > 1 && points.count == times.count && until >= times[0] else { return [] }
    var distance = [0.0], knots = [points[0]], positions = [0.0], indices = [0]
    for i in 1..<points.count {
        let step = hypot(Double(points[i].x-points[i-1].x), Double(points[i].y-points[i-1].y))
        distance.append(distance.last!+step)
        if step > 1e-8 { knots.append(points[i]); positions.append(distance.last!) }
        indices.append(knots.count-1)
    }
    guard knots.count > 1 else { return zip(points,times).filter { $0.1 <= until } }
    knots = fairTraceAnchors(knots,positions,tolerance)
    let n = knots.count
    func derivatives(_ values: [Double]) -> [Double] {
        var diagonal = Array(repeating: 1.0,count: n), rhs = Array(repeating: 0.0,count: n)
        var upper = Array(repeating: 0.0,count: n)
        if n > 2 {
            for i in 1..<(n-1) {
                let a = positions[i]-positions[i-1], b = positions[i+1]-positions[i]
                let factor = a/diagonal[i-1]
                diagonal[i] = 2*(a+b)-factor*upper[i-1]
                upper[i] = b
                rhs[i] = 6*((values[i+1]-values[i])/b-(values[i]-values[i-1])/a)-factor*rhs[i-1]
            }
        }
        var result = Array(repeating: 0.0,count: n)
        for i in stride(from: n-2, through: 0, by: -1) {
            result[i] = (rhs[i]-upper[i]*result[i+1])/diagonal[i]
        }
        return result
    }
    let xs = knots.map { Double($0.x) }, ys = knots.map { Double($0.y) }
    let mx = derivatives(xs), my = derivatives(ys)
    var samples = [(points[0],times[0])]
    for i in 1..<points.count {
        if times[i-1] >= until { break }
        let dt = times[i]-times[i-1], fraction = min(1,(until-times[i-1])/dt)
        let span = distance[i]-distance[i-1], j = min(indices[i-1],n-2)
        let h = positions[j+1]-positions[j]
        let steps = max(1,Int(ceil(span*fraction/max(0.5,spacing))))
        for step in 1...steps {
            let f = fraction*Double(step)/Double(steps)
            let s = distance[i-1]+span*f, b = (s-positions[j])/h, a = 1-b
            func at(_ values: [Double], _ second: [Double]) -> Double {
                a*values[j]+b*values[j+1]+((a*a*a-a)*second[j]+(b*b*b-b)*second[j+1])*h*h/6
            }
            samples.append((CGPoint(x: at(xs,mx),y: at(ys,my)),times[i-1]+f*dt))
        }
    }
    return samples
}

func trailVertices(_ rawPoints: [CGPoint], _ rawTimes: [Double], _ elapsed: Double, _ maxLength: Double,
                   _ tailSeconds: Double = 0.45, _ spacing: Double = 8, tolerance: Double = 0,
                   startTaper: Double = 0) -> [TrailVertex] {
    let samples = smoothTraceSamples(rawPoints, rawTimes, spacing, until: elapsed, tolerance: tolerance)
    return trailVertices(samples, elapsed, maxLength, tailSeconds, spacing, startTaper: startTaper)
}

func trailVertices(_ samples: [(CGPoint,Double)], _ elapsed: Double, _ maxLength: Double,
                   _ tailSeconds: Double, _ spacing: Double, startTaper: Double = 0) -> [TrailVertex] {
    var visible = Array(samples.prefix { $0.1 <= elapsed+1e-9 })
    if let last = visible.last, last.1 < elapsed, visible.count < samples.count {
        let next = samples[visible.count], f = (elapsed-last.1)/(next.1-last.1)
        visible.append((CGPoint(x: last.0.x+(next.0.x-last.0.x)*f, y: last.0.y+(next.0.y-last.0.y)*f),elapsed))
    }
    let points = visible.map { $0.0 }, times = visible.map { $0.1 }
    guard points.count > 1, points.count == times.count, maxLength > 0 else { return [] }
    var result = [TrailVertex(point: points.last!, strength: 1.0)]
    var travelled = 0.0
    for i in stride(from: points.count - 1, through: 1, by: -1) {
        let newer = points[i], older = points[i - 1]
        let distance = hypot(Double(newer.x - older.x), Double(newer.y - older.y))
        let age = max(0, elapsed - times[i]), interval = times[i] - times[i - 1]
        if age >= tailSeconds || travelled >= maxLength { break }
        if distance == 0 { continue }
        let fraction = min(1, (maxLength - travelled) / distance, interval > 0 ? (tailSeconds - age) / interval : 1)
        let steps = max(1, Int(ceil(distance * fraction / spacing)))
        for step in 1...steps {
            let f = fraction * Double(step) / Double(steps)
            let strength = max(0, min(1 - (age + interval * f) / tailSeconds, 1 - (travelled + distance * f) / maxLength))
            result.append(TrailVertex(point: CGPoint(x: newer.x + (older.x - newer.x) * f,
                                                    y: newer.y + (older.y - newer.y) * f), strength: strength))
        }
        travelled += distance * fraction
        if fraction < 1 { break }
    }
    result.reverse()
    if startTaper > 0 {
        var distances = [0.0]
        for i in 1..<result.count {
            distances.append(distances.last!+hypot(Double(result[i].point.x-result[i-1].point.x),
                                                   Double(result[i].point.y-result[i-1].point.y)))
        }
        let length = min(startTaper,distances.last!)
        if length > 0 {
            result = result.indices.map { i in
                let u = min(1,distances[i]/length)
                return TrailVertex(point: result[i].point,strength: result[i].strength*u*u*(3-2*u))
            }
        }
    }
    return result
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
    let show_hole_map: Bool?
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
    let designHeight: CGFloat = isSummary ? (holes.count > 9 ? 258 : 144) : 132 + (card.completed_holes == nil ? 0 : 48)
    let px = (card.x ?? cw * 0.06) * Double(w) / cw
    let py = (card.y ?? ch * 0.10) * Double(h) / ch
    let pw = (card.width ?? cw * (isSummary ? 0.86 : 0.56)) * Double(w) / cw
    var rasters: [CardRaster] = []
    func raster(_ rx: Double, _ ry: Double, _ rw: Double, _ dh: CGFloat, _ paint: (CGContext, ([UInt32], (CGContext) -> Void) -> Void, @escaping (CGContext, String, CGFloat, CGFloat, CGFloat, CGFloat) -> Void) -> Void) throws {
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
            ctx.setFillColor(gray: style == .A ? 0.74 : (style == .D ? 0.78 : 0.95), alpha: 1)
            ctx.fill(CGRect(x: 0, y: 0, width: 600, height: dh))
        }
        // The context argument is supplied inside a layer so text always paints into a mask.
        layer(style.ink) { ctx in paint(ctx, layer, text) }
        rasters.append(CardRaster(x: x, y: y, w: width, h: height, layers: layers))
    }
    if let map = card.hole_map, card.show_hole_map != false {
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
    }
    if card.mapOnly { return rasters }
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
            let holeLabel: String
            if let number = card.hole_label.flatMap(Int.init), number > 0 && number < 100 {
                holeLabel = String(format: "%02d", number)
            } else { holeLabel = card.hole_label ?? "—" }
            let isResult = card.gross_score != nil
            let value = "\(card.gross_score ?? card.stroke!) 杆"
            ctx.setAlpha(0.75)
            text(ctx, "洞号", 24, 14, 84, 23)
            text(ctx, "PAR", 152, 14, 72, 23)
            text(ctx, isResult ? "本洞成绩" : "当前杆", 266, 14, 310, 23)
            ctx.setAlpha(1)
            text(ctx, holeLabel, 24, 62, 84, 44)
            text(ctx, "\(card.par!)", 158, 62, 66, 44)
            layer(style == .D ? style.accent : style.ink) { separator in
                separator.setFillColor(gray: style == .D ? 0.55 : 0.28, alpha: 1)
                for x: CGFloat in [128, 242] { separator.fill(CGRect(x: x, y: 20, width: 1.5, height: 92)) }
            }
            if style == .B {
                layer(style.accent) { $0.fill(CGRect(x: 256, y: 54, width: 160, height: 64)) }
            }
            layer(style == .D ? style.accent : style.ink) { text($0, value, 266, 50, 144, 56) }
            if let score = card.gross_score {
                layer(style == .A ? style.ink : style.accent) { badge in
                    badge.addPath(CGPath(roundedRect: CGRect(x: 468, y: 66, width: 108, height: 44), cornerWidth: 7, cornerHeight: 7, transform: nil))
                    badge.fillPath()
                }
                layer(style.background) { text($0, relativeScore(score - card.par!), 484, 67, 76, 30) }
            }
            if card.completed_holes != nil {
                text(ctx, "\(scopeLabel) \(totals.relative.map(relativeScore) ?? (holes.isEmpty ? "—" : "未知")) · 已完成 \(holes.count) 洞", 24, designHeight - 36, 552, 24)
            }
        }
        layer(style.accent) { mark in
            if isSummary || style == .B { mark.fill(CGRect(x: 0, y: 0, width: style == .B ? 6 : 4, height: designHeight)) }
            if style == .D { mark.fill(CGRect(x: 0, y: designHeight - 3, width: 600, height: 3)) }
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
    if card.hole_map != nil, card.show_hole_map != false, let map = rasters.first {
        let bounds = CGRect(x: map.x, y: map.y, width: map.w, height: map.h)
        try require(rasters.dropFirst().allSatisfy { !bounds.intersects(CGRect(x: $0.x, y: $0.y, width: $0.w, height: $0.h)) },
                    "Hole map overlaps the scorecard; move the scorecard or choose the other map corner.")
    }
    return rasters
}
